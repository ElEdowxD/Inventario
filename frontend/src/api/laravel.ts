import { NetworkError } from './transfers';
import type { Transfer, TransferPayload } from './transfers';

export type TransferBranch = { id: number; name: string; subsidiary: number | string };
export type TransferProduct = { id: number; sku: string; name: string };
export type TransferOptions = {
	branches: TransferBranch[];
	originBranchIds: number[];
	products: TransferProduct[];
};
export type SendTransfer = (payload: TransferPayload, key: string) => Promise<Transfer>;

export type Viewer = {
	id: number;
	name: string;
	email: string;
	is_admin: boolean;
	can_transfer_stock: boolean;
};
export type InventoryUser = Viewer & { is_active: boolean; branch_ids: number[] };
export type UserDraft = Omit<InventoryUser, 'id' | 'is_admin'> & { password: string };
export type UserList = { users: InventoryUser[]; branches: TransferBranch[] };
export type TransitRow = Pick<Transfer, 'id' | 'quantity' | 'note' | 'status'> & {
	sku: string;
	product: string;
	origin: string;
	destination: string;
	created_at: string;
};
export type TransitPage = { data: TransitRow[]; total: number; current_page: number; last_page: number };

export class InventoryHttpError extends Error {
	constructor(
		readonly status: number,
		message: string,
		readonly errors: Record<string, string[]> = {},
	) {
		super(message);
	}
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
	const headers = new Headers(options.headers);
	headers.set('Accept', 'application/json');
	const method = options.method ?? 'GET';

	if (options.body) headers.set('Content-Type', 'application/json');
	if (method !== 'GET') {
		const csrf = document.cookie.split('; ').find((entry) => entry.startsWith('XSRF-TOKEN='));
		if (csrf) headers.set('X-XSRF-TOKEN', decodeURIComponent(csrf.slice('XSRF-TOKEN='.length)));
	}

	const response = await fetch(path, { ...options, headers, credentials: 'same-origin' });
	if (response.status === 204) return undefined as T;

	const body: unknown = await response.json().catch(() => null);
	if (!response.ok) {
		const failure = body as { message?: string; errors?: Record<string, string[]> } | null;
		const messages: Record<number, string> = {
			401: 'Tu sesión no está disponible. Vuelve a iniciar sesión.',
			419: 'Tu sesión no está disponible. Vuelve a iniciar sesión.',
			429: 'Hay demasiados intentos. Espera un momento antes de continuar.',
		};
		const message = response.status >= 500
			? 'El servidor no pudo completar la operación.'
			: messages[response.status] ?? failure?.message ?? 'No se pudo completar la operación.';
		throw new InventoryHttpError(response.status, message, failure?.errors);
	}

	if (body === null) throw new Error('La respuesta del servidor está incompleta.');
	return body as T;
}

export const loadTransferOptions = (signal: AbortSignal) => request<TransferOptions>('/api/transfer-options', { signal });
export const loadTransfers = (page: number, signal: AbortSignal) => request<TransitPage>(`/api/transfers?page=${page}`, { signal });
export const loadUsers = (signal: AbortSignal) => request<UserList>('/api/users', { signal });

export async function loadSession(signal: AbortSignal): Promise<Viewer | null> {
	try {
		return await request<Viewer>('/api/auth/session', { signal });
	} catch (error) {
		if (error instanceof InventoryHttpError && [401, 403].includes(error.status)) return null;
		throw error;
	}
}

export async function signIn(email: string, password: string): Promise<Viewer> {
	await request<void>('/sanctum/csrf-cookie');
	return request<Viewer>('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
}

export const signOut = () => request<void>('/api/auth/logout', { method: 'POST' });

export function saveUser(user: UserDraft, id?: number): Promise<InventoryUser> {
	return request<InventoryUser>(id === undefined ? '/api/users' : `/api/users/${id}`, {
		method: id === undefined ? 'POST' : 'PATCH',
		body: JSON.stringify({ ...user, password: user.password || null }),
	});
}

export const createLaravelTransfer: SendTransfer = async (payload, key) => {
	try {
		const transfer = await request<Transfer>(`/api/branches/${payload.from_branch_id}/transfers`, {
			method: 'POST',
			headers: { 'Idempotency-Key': key },
			body: JSON.stringify(payload),
		});
		if (transfer && Number.isSafeInteger(transfer.id) && transfer.status === 'in_transit') return transfer;
	} catch (error) {
		// Un error de transporte o un 5xx puede llegar después de haber guardado el traslado.
		if (error instanceof InventoryHttpError && error.status < 500) throw error;
	}

	throw new NetworkError();
};
