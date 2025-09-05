import { Server } from 'socket.io';
export declare enum Role {
    JACK = "Jack (Killer)",
    QUEEN = "Queen (Doctor)",
    KING = "King (Inspector)",
    CIVILIAN = "Civilian"
}
interface Player {
    id: string;
    name: string;
    role?: Role;
    isAlive: boolean;
}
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
export declare class GameService {
    private gameState;
    findPlayerByRole(role: Role): Player | undefined;
    checkWinCondition(): string | null;
    recordNightAction(role: Role, targetId: string): void;
    resetNightActions(): void;
    processNight(server: Server): {
        announcement: string;
        victim: Player | null;
    };
    assignRoles(): void;
    addPlayer(id: string, name: string): void;
    removePlayer(id: string): void;
    recordVote(voterId: string, targetId: string): void;
    tallyVotes(): {
        announcement: string;
    };
    getGameState(): GameState;
}
export {};
