import { Query } from "node-appwrite";

export interface CleanupUser {
    $id: string;
    email: string;
    prefs?: Record<string, unknown> | null;
    $createdAt: string;
}

export interface UsersPager {
    list(queries: string[]): Promise<{ users: CleanupUser[] }>;
}

/**
 * Every user, page by page (cursor-based), so guests beyond the first
 * page are reached too.
 */
export async function* allUsers(users: UsersPager, pageSize = 100): AsyncGenerator<CleanupUser> {
    let cursor: string | null = null;
    for (;;) {
        const queries = [Query.limit(pageSize)];
        if (cursor) queries.push(Query.cursorAfter(cursor));
        const page = await users.list(queries);
        for (const user of page.users) yield user;
        if (page.users.length < pageSize) return;
        cursor = page.users[page.users.length - 1].$id;
    }
}
