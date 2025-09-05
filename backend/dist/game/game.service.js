"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.GameService = exports.Role = void 0;
const common_1 = require("@nestjs/common");
const lodash_1 = require("lodash");
var Role;
(function (Role) {
    Role["JACK"] = "Jack (Killer)";
    Role["QUEEN"] = "Queen (Doctor)";
    Role["KING"] = "King (Inspector)";
    Role["CIVILIAN"] = "Civilian";
})(Role || (exports.Role = Role = {}));
let GameService = class GameService {
    gameState = {
        players: [],
        phase: 'LOBBY',
        nightActions: { killed: null, saved: null, inspected: null },
        votes: new Map(),
    };
    findPlayerByRole(role) {
        return this.gameState.players.find((p) => p.role === role);
    }
    checkWinCondition() {
        const livingPlayers = this.gameState.players.filter((p) => p.isAlive);
        const mafiaCount = livingPlayers.filter((p) => p.role === Role.JACK).length;
        const civilianCount = livingPlayers.filter((p) => p.role !== Role.JACK).length;
        if (mafiaCount === 0) {
            this.gameState.phase = 'LOBBY';
            return 'GAME OVER: The Civilians have won!';
        }
        if (mafiaCount >= civilianCount) {
            this.gameState.phase = 'LOBBY';
            return 'GAME OVER: The Mafia has won!';
        }
        return null;
    }
    recordNightAction(role, targetId) {
        if (role === Role.JACK)
            this.gameState.nightActions.killed = targetId;
        if (role === Role.KING)
            this.gameState.nightActions.inspected = targetId;
        if (role === Role.QUEEN)
            this.gameState.nightActions.saved = targetId;
    }
    resetNightActions() {
        this.gameState.nightActions = {
            killed: null,
            saved: null,
            inspected: null,
        };
    }
    processNight(server) {
        const { killed, saved, inspected } = this.gameState.nightActions;
        let victim = null;
        let announcement = 'It was a quiet night... everyone survived.';
        if (inspected) {
            const king = this.findPlayerByRole(Role.KING);
            const inspectedPlayer = this.gameState.players.find((p) => p.id === inspected);
            if (king && inspectedPlayer && king.isAlive) {
                const result = inspectedPlayer.role === Role.JACK ||
                    inspectedPlayer.role === Role.KING ||
                    inspectedPlayer.role === Role.QUEEN
                    ? 'NOT CIVILIAN'
                    : 'CIVILIAN';
                server.to(king.id).emit('inspectionResult', {
                    name: inspectedPlayer.name,
                    alignment: result,
                });
            }
        }
        const queen = this.findPlayerByRole(Role.QUEEN);
        const jack = this.findPlayerByRole(Role.JACK);
        const wasSaveSuccessful = saved && queen && queen.isAlive && saved === killed;
        if (wasSaveSuccessful) {
            announcement = `A player was attacked, but the Queen (Doctor) saved them!`;
        }
        else if (killed && jack && jack.isAlive) {
            const killedPlayer = this.gameState.players.find((p) => p.id === killed);
            if (killedPlayer) {
                victim = killedPlayer;
                victim.isAlive = false;
                announcement = `${victim.name} was killed during the night. Their role was ${victim.role}.`;
            }
        }
        this.gameState.phase = 'DAY';
        this.resetNightActions();
        return { announcement, victim };
    }
    assignRoles() {
        const players = this.gameState.players;
        const roles = [Role.JACK, Role.QUEEN, Role.KING];
        while (roles.length < players.length) {
            roles.push(Role.CIVILIAN);
        }
        const shuffledRoles = (0, lodash_1.shuffle)(roles);
        players.forEach((player, index) => {
            player.role = shuffledRoles[index];
        });
        this.gameState.phase = 'NIGHT';
        console.log('Roles have been assigned:', this.gameState.players);
    }
    addPlayer(id, name) {
        if (this.gameState.players.length === 0) {
            this.gameState.hostId = id;
        }
        const newPlayer = { id, name, isAlive: true };
        this.gameState.players.push(newPlayer);
        console.log('Current Players:', this.gameState.players);
    }
    removePlayer(id) {
        this.gameState.players = this.gameState.players.filter((player) => player.id !== id);
    }
    recordVote(voterId, targetId) {
        this.gameState.votes.set(voterId, targetId);
    }
    tallyVotes() {
        const voteCounts = new Map();
        for (const targetId of this.gameState.votes.values()) {
            voteCounts.set(targetId, (voteCounts.get(targetId) || 0) + 1);
        }
        let playersWithMaxVotes = [];
        let maxVotes = 0;
        for (const count of voteCounts.values()) {
            if (count > maxVotes) {
                maxVotes = count;
            }
        }
        for (const [playerId, count] of voteCounts.entries()) {
            if (count === maxVotes && maxVotes > 0) {
                playersWithMaxVotes.push(playerId);
            }
        }
        let announcement = `The town has voted. `;
        if (playersWithMaxVotes.length === 1) {
            const eliminatedPlayerId = playersWithMaxVotes[0];
            const eliminatedPlayer = this.gameState.players.find((p) => p.id === eliminatedPlayerId);
            if (eliminatedPlayer) {
                eliminatedPlayer.isAlive = false;
                announcement += `${eliminatedPlayer.name} has been eliminated.`;
            }
        }
        else {
            announcement += `The vote was a tie! No one has been eliminated.`;
        }
        this.gameState.votes.clear();
        return { announcement };
    }
    getGameState() {
        return this.gameState;
    }
};
exports.GameService = GameService;
exports.GameService = GameService = __decorate([
    (0, common_1.Injectable)()
], GameService);
//# sourceMappingURL=game.service.js.map