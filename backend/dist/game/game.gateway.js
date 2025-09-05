"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.GameGateway = void 0;
const websockets_1 = require("@nestjs/websockets");
const socket_io_1 = require("socket.io");
const game_service_1 = require("./game.service");
let GameGateway = class GameGateway {
    gameService;
    server;
    constructor(gameService) {
        this.gameService = gameService;
    }
    handleConnection(client) {
        console.log(`✅ Client Connected: ${client.id}`);
    }
    handleDisconnect(client) {
        console.log(`❌ Client Disconnected: ${client.id}`);
        this.gameService.removePlayer(client.id);
        this.server.emit('updateLobby', this.gameService.getGameState());
    }
    handleJoinLobby(playerName, client) {
        console.log(`Player ${playerName} is joining lobby.`);
        this.gameService.addPlayer(client.id, playerName);
        this.server.emit('updateLobby', this.gameService.getGameState());
    }
    handleStartGame(client) {
        if (client.id !== this.gameService.getGameState().hostId) {
            return;
        }
        this.gameService.assignRoles();
        const gameState = this.gameService.getGameState();
        this.server.emit('gameStarted', { phase: gameState.phase });
        gameState.players.forEach((player) => {
            this.server.to(player.id).emit('yourRole', { role: player.role });
        });
        const jack = this.gameService.findPlayerByRole(game_service_1.Role.JACK);
        if (jack) {
            const livingTargets = gameState.players.filter((p) => p.isAlive);
            this.server.to(jack.id).emit('promptAction', {
                role: game_service_1.Role.JACK,
                targets: livingTargets.map((p) => ({ id: p.id, name: p.name })),
            });
        }
    }
    handleAction(data) {
        this.gameService.recordNightAction(data.role, data.targetId);
        console.log(`Action submitted by ${data.role}: target is ${data.targetId}`);
        const gameState = this.gameService.getGameState();
        let nextRoleToPrompt = null;
        if (data.role === game_service_1.Role.JACK)
            nextRoleToPrompt = game_service_1.Role.KING;
        if (data.role === game_service_1.Role.KING)
            nextRoleToPrompt = game_service_1.Role.QUEEN;
        if (nextRoleToPrompt) {
            const nextPlayer = this.gameService.findPlayerByRole(nextRoleToPrompt);
            if (nextPlayer) {
                const livingTargets = gameState.players.filter((p) => p.isAlive);
                this.server.to(nextPlayer.id).emit('promptAction', {
                    role: nextRoleToPrompt,
                    targets: livingTargets.map((p) => ({ id: p.id, name: p.name })),
                });
            }
        }
        else {
            const { announcement, victim } = this.gameService.processNight(this.server);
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
    handleVote(targetId, client) {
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
            }
            else {
                console.log('No winner yet. Starting next night phase.');
                const gameState = this.gameService.getGameState();
                gameState.phase = 'NIGHT';
                this.server.emit('nightPhaseStart', { phase: gameState.phase });
                const jack = this.gameService.findPlayerByRole(game_service_1.Role.JACK);
                if (jack && jack.isAlive) {
                    const livingTargets = this.gameService
                        .getGameState()
                        .players.filter((p) => p.isAlive);
                    this.server.to(jack.id).emit('promptAction', {
                        role: game_service_1.Role.JACK,
                        targets: livingTargets.map((p) => ({ id: p.id, name: p.name })),
                    });
                }
            }
        }
    }
};
exports.GameGateway = GameGateway;
__decorate([
    (0, websockets_1.WebSocketServer)(),
    __metadata("design:type", socket_io_1.Server)
], GameGateway.prototype, "server", void 0);
__decorate([
    (0, websockets_1.SubscribeMessage)('joinLobby'),
    __param(0, (0, websockets_1.MessageBody)()),
    __param(1, (0, websockets_1.ConnectedSocket)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, socket_io_1.Socket]),
    __metadata("design:returntype", void 0)
], GameGateway.prototype, "handleJoinLobby", null);
__decorate([
    (0, websockets_1.SubscribeMessage)('startGame'),
    __param(0, (0, websockets_1.ConnectedSocket)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [socket_io_1.Socket]),
    __metadata("design:returntype", void 0)
], GameGateway.prototype, "handleStartGame", null);
__decorate([
    (0, websockets_1.SubscribeMessage)('submitAction'),
    __param(0, (0, websockets_1.MessageBody)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], GameGateway.prototype, "handleAction", null);
__decorate([
    (0, websockets_1.SubscribeMessage)('submitVote'),
    __param(0, (0, websockets_1.MessageBody)()),
    __param(1, (0, websockets_1.ConnectedSocket)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, socket_io_1.Socket]),
    __metadata("design:returntype", void 0)
], GameGateway.prototype, "handleVote", null);
exports.GameGateway = GameGateway = __decorate([
    (0, websockets_1.WebSocketGateway)(3001, { cors: '*' }),
    __metadata("design:paramtypes", [game_service_1.GameService])
], GameGateway);
//# sourceMappingURL=game.gateway.js.map