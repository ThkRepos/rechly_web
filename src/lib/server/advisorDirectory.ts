import type { Models, Teams, Users } from "node-appwrite";
import { Query } from "node-appwrite";
import { ADVISOR_ROLE, type AdvisorDirectory, type AdvisorMembership } from "@/lib/server/advisorAccess";

/**
 * AdvisorDirectory on top of Appwrite Teams.
 *
 * Not exercised by the automated tests (they use an in-memory directory):
 * it needs a live Appwrite instance with working e-mail. See
 * docs/STEUERBERATER.md for the manual check before switching the feature on.
 */

interface TeamsClients {
    /** Teams as the signed-in owner (lazy: only owner routes have a session to use). */
    owner: () => Promise<Teams>;
    admin: { teams: Teams; users: Users };
    guest: { teams: Teams };
}

export function createAppwriteDirectory(clients: TeamsClients): AdvisorDirectory {
    const { admin, guest } = clients;

    const toMembership = async (membership: Models.Membership): Promise<AdvisorMembership> => {
        let email = membership.userEmail ?? "";
        let name = membership.userName ?? "";
        // Membership privacy settings can hide these fields; the server key may read them from the user.
        if (!email && membership.userId) {
            try {
                const user = await admin.users.get(membership.userId);
                email = user.email ?? "";
                name = name || (user.name ?? "");
            } catch {
                // Leave empty: the access rules do not depend on the e-mail address.
            }
        }
        return {
            id: membership.$id,
            teamId: membership.teamId,
            userId: membership.userId,
            email,
            name,
            roles: Array.isArray(membership.roles) ? membership.roles : [],
            invitedAt: membership.invited,
            joinedAt: membership.confirm && membership.joined ? membership.joined : null,
            confirmed: membership.confirm === true,
        };
    };

    return {
        async createTeam(teamId, name) {
            await (await clients.owner()).create(teamId, name);
        },
        async invite(teamId, email, url) {
            const teams = await clients.owner();
            return toMembership(await teams.createMembership(teamId, [ADVISOR_ROLE], email, undefined, undefined, url));
        },
        async listTeamMemberships(teamId) {
            const result = await admin.teams.listMemberships(teamId, [Query.limit(100)]);
            return Promise.all(result.memberships.map(toMembership));
        },
        async listUserMemberships(userId) {
            const result = await admin.users.listMemberships(userId, [Query.limit(100)]);
            return Promise.all(result.memberships.map(toMembership));
        },
        async removeMembership(teamId, membershipId) {
            await admin.teams.deleteMembership(teamId, membershipId);
        },
        async confirm(teamId, membershipId, userId, secret) {
            await guest.teams.updateMembershipStatus(teamId, membershipId, userId, secret);
        },
    };
}
