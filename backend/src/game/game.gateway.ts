// src/game/game.gateway.ts
import {
  WebSocketGateway,
  SubscribeMessage,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  WebSocketServer,
  ConnectedSocket,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { GameService, Role } from './game.service';

@WebSocketGateway(3001, { cors: '*' })
export class GameGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;
  constructor(private readonly gameService: GameService) {}

  handleConnection(client: Socket) {
    console.log(`✅ Client Connected: ${client.id}`);
  }

  handleDisconnect(client: Socket) {
    console.log(`❌ Client Disconnected: ${client.id}`);
    this.gameService.removePlayer(client.id);
    this.server.emit('updateLobby', this.gameService.getGameState());
  }

  @SubscribeMessage('joinLobby')
  handleJoinLobby(
    @MessageBody() playerName: string,
    @ConnectedSocket() client: Socket,
  ) {
    console.log(`Player ${playerName} is joining lobby.`);
    this.gameService.addPlayer(client.id, playerName);
    this.server.emit('updateLobby', this.gameService.getGameState());
  }

  @SubscribeMessage('startGame')
  handleStartGame(@ConnectedSocket() client: Socket) {
    if (client.id !== this.gameService.getGameState().hostId) {
      return;
    }

    this.gameService.assignRoles();
    const gameState = this.gameService.getGameState();
    this.server.emit('gameStarted', { phase: gameState.phase });

    gameState.players.forEach((player) => {
      this.server.to(player.id).emit('yourRole', { role: player.role });
    });

    const jack = this.gameService.findPlayerByRole(Role.JACK);
    if (jack) {
      const livingTargets = gameState.players.filter((p) => p.isAlive);
      this.server.to(jack.id).emit('promptAction', {
        role: Role.JACK,
        targets: livingTargets.map((p) => ({ id: p.id, name: p.name })),
      });
    }
  }

  @SubscribeMessage('submitAction')
  handleAction(@MessageBody() data: { role: Role; targetId: string }) {
    this.gameService.recordNightAction(data.role, data.targetId);
    console.log(`Action submitted by ${data.role}: target is ${data.targetId}`);

    const gameState = this.gameService.getGameState();
    let nextRoleToPrompt: Role | null = null;

    if (data.role === Role.JACK) nextRoleToPrompt = Role.KING;
    if (data.role === Role.KING) nextRoleToPrompt = Role.QUEEN;

    if (nextRoleToPrompt) {
      const nextPlayer = this.gameService.findPlayerByRole(nextRoleToPrompt);
      if (nextPlayer) {
        const livingTargets = gameState.players.filter((p) => p.isAlive);
        this.server.to(nextPlayer.id).emit('promptAction', {
          role: nextRoleToPrompt,
          targets: livingTargets.map((p) => ({ id: p.id, name: p.name })),
        });
      }
    } else {
      // --- FIX 3: Pass 'this.server' to the service method ---
      const { announcement, victim } = this.gameService.processNight(
        this.server,
      );

      this.server.emit('dayPhaseStart', {
        announcement,
        victim: victim ? { id: victim.id, name: victim.name } : null,
        phase: 'DAY',
      });

      console.log('Starting 10s discussion timer...');
      setTimeout(() => {
        console.log('Voting phase has begun.');
        const livingPlayers = this.gameService
          .getGameState()
          .players.filter((p) => p.isAlive);
        this.server.emit('startVotingPhase', {
          targets: livingPlayers.map((p) => ({ id: p.id, name: p.name })),
        });
      }, 10000);
    }
  }

  @SubscribeMessage('submitVote')
  handleVote(@MessageBody() targetId: string, @ConnectedSocket() client: Socket) {
    this.gameService.recordVote(client.id, targetId);

    const livingPlayers = this.gameService
      .getGameState()
      .players.filter((p) => p.isAlive);
    const currentVotes = this.gameService.getGameState().votes.size;

    if (currentVotes === livingPlayers.length) {
      const { announcement } = this.gameService.tallyVotes();
      this.server.emit('voteResult', { announcement });

      const winMessage = this.gameService.checkWinCondition();
      if (winMessage) {
        this.server.emit('gameOver', { message: winMessage });
      } else {
        console.log('No winner yet. Starting next night phase.');
        const gameState = this.gameService.getGameState();
        gameState.phase = 'NIGHT';
        this.server.emit('nightPhaseStart', { phase: gameState.phase });

        const jack = this.gameService.findPlayerByRole(Role.JACK);
        if (jack && jack.isAlive) {
          const livingTargets = this.gameService
            .getGameState()
            .players.filter((p) => p.isAlive);
          this.server.to(jack.id).emit('promptAction', {
            role: Role.JACK,
            targets: livingTargets.map((p) => ({ id: p.id, name: p.name })),
          });
        }
      }
    }
  }
}
