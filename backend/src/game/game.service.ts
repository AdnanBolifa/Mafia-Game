// src/game/game.service.ts
import { Injectable } from '@nestjs/common';
import { shuffle } from 'lodash';
import { Server } from 'socket.io'; // --- FIX 1: Import the Server type ---

// Define the roles
export enum Role {
  JACK = 'Jack (Killer)',
  QUEEN = 'Queen (Doctor)',
  KING = 'King (Inspector)',
  CIVILIAN = 'Civilian',
}
// Define what a player looks like
interface Player {
  id: string; // This will be the socket ID
  name: string;
  role?: Role;
  isAlive: boolean;
}

// Define what the game state looks like
interface GameState {
  hostId?: string | null;
  phase: 'LOBBY' | 'NIGHT' | 'DAY';
  players: Player[];
  votes: Map<string, string>;
  nightActions: {
    killed: string | null;
    saved: string | null;
    inspected: string | null;
  };
}

@Injectable()
export class GameService {
  // Store the state of our single game room in memory
  private gameState: GameState = {
    players: [],
    phase: 'LOBBY',
    nightActions: { killed: null, saved: null, inspected: null },
    votes: new Map(),
  };

  // Helper function to find a player by their role
  findPlayerByRole(role: Role): Player | undefined {
    return this.gameState.players.find((p) => p.role === role);
  }

  checkWinCondition(): string | null {
    const livingPlayers = this.gameState.players.filter((p) => p.isAlive);

    const mafiaCount = livingPlayers.filter((p) => p.role === Role.JACK).length;
    const civilianCount = livingPlayers.filter(
      (p) => p.role !== Role.JACK,
    ).length;

    if (mafiaCount === 0) {
      this.gameState.phase = 'LOBBY'; // Reset for a new game
      return 'GAME OVER: The Civilians have won!';
    }

    if (mafiaCount >= civilianCount) {
      this.gameState.phase = 'LOBBY'; // Reset for a new game
      return 'GAME OVER: The Mafia has won!';
    }

    return null; // No winner yet, the game continues
  }
  // A new method to record an action
  recordNightAction(role: Role, targetId: string) {
    if (role === Role.JACK) this.gameState.nightActions.killed = targetId;
    if (role === Role.KING) this.gameState.nightActions.inspected = targetId;
    if (role === Role.QUEEN) this.gameState.nightActions.saved = targetId;
  }

  // A method to reset actions for the next night
  resetNightActions() {
    this.gameState.nightActions = {
      killed: null,
      saved: null,
      inspected: null,
    };
  }

  // --- FIX 1: Add 'server: Server' as an argument ---
  processNight(server: Server) {
    const { killed, saved, inspected } = this.gameState.nightActions;
    let victim: Player | null = null;
    let announcement = 'It was a quiet night... everyone survived.';
    
    // --- KING'S ACTION ---
    if (inspected) {
      const king = this.findPlayerByRole(Role.KING);
      const inspectedPlayer = this.gameState.players.find(
        (p) => p.id === inspected,
      );
      if (king && inspectedPlayer && king.isAlive) {
        const result =
          inspectedPlayer.role === Role.JACK ||
          inspectedPlayer.role === Role.KING ||
          inspectedPlayer.role === Role.QUEEN
            ? 'NOT CIVILIAN'
            : 'CIVILIAN';

        // Send a private message to the King with the result
        server.to(king.id).emit('inspectionResult', {
          name: inspectedPlayer.name,
          alignment: result,
        });
      }
    }

    // --- QUEEN'S & JACK'S ACTIONS ---
    const queen = this.findPlayerByRole(Role.QUEEN);
    const jack = this.findPlayerByRole(Role.JACK);
    const wasSaveSuccessful = saved && queen && queen.isAlive && saved === killed;
    
    if (wasSaveSuccessful) {
      announcement = `A player was attacked, but the Queen (Doctor) saved them!`;
    } else if (killed && jack && jack.isAlive) {
      const killedPlayer = this.gameState.players.find((p) => p.id === killed);
      if (killedPlayer) {
        victim = killedPlayer;
        victim.isAlive = false; // Mark the player as dead
        announcement = `${victim.name} was killed during the night. Their role was ${victim.role}.`;
      }
    }

    // Prepare for the next phase
    this.gameState.phase = 'DAY';
    this.resetNightActions(); // Clear actions for the next night

    return { announcement, victim };
  }

  assignRoles() {
    const players = this.gameState.players;
    const roles: Role[] = [Role.JACK, Role.QUEEN, Role.KING];
    while (roles.length < players.length) {
      roles.push(Role.CIVILIAN);
    }

    const shuffledRoles = shuffle(roles);
    players.forEach((player, index) => {
      player.role = shuffledRoles[index];
    });

    this.gameState.phase = 'NIGHT';
    console.log('Roles have been assigned:', this.gameState.players);
  }

  addPlayer(id: string, name: string) {
    if (this.gameState.players.length === 0) {
      this.gameState.hostId = id;
    }
    const newPlayer: Player = { id, name, isAlive: true };
    this.gameState.players.push(newPlayer);
    console.log('Current Players:', this.gameState.players);
  }

  removePlayer(id: string) {
    this.gameState.players = this.gameState.players.filter(
      (player) => player.id !== id,
    );
  }

  recordVote(voterId: string, targetId: string) {
    this.gameState.votes.set(voterId, targetId);
  }

  // --- FIX 2: Correct logic for handling tied votes ---
  tallyVotes() {
    const voteCounts = new Map<string, number>();
    for (const targetId of this.gameState.votes.values()) {
      voteCounts.set(targetId, (voteCounts.get(targetId) || 0) + 1);
    }

    let playersWithMaxVotes: string[] = [];
    let maxVotes = 0;

    // Find the maximum number of votes any player received
    for (const count of voteCounts.values()) {
      if (count > maxVotes) {
        maxVotes = count;
      }
    }

    // Find all players who have that maximum number of votes
    for (const [playerId, count] of voteCounts.entries()) {
      if (count === maxVotes && maxVotes > 0) {
        playersWithMaxVotes.push(playerId);
      }
    }

    let announcement = `The town has voted. `;

    // If only one player has the most votes, they are eliminated.
    if (playersWithMaxVotes.length === 1) {
      const eliminatedPlayerId = playersWithMaxVotes[0];
      const eliminatedPlayer = this.gameState.players.find(
        (p) => p.id === eliminatedPlayerId,
      );
      if (eliminatedPlayer) {
        eliminatedPlayer.isAlive = false;
        announcement += `${eliminatedPlayer.name} has been eliminated.`;
      }
    } else {
      // If there's a tie (or no votes), no one is eliminated.
      announcement += `The vote was a tie! No one has been eliminated.`;
    }

    this.gameState.votes.clear();
    return { announcement };
  }

  getGameState() {
    return this.gameState;
  }
}
