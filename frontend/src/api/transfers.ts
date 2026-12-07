import { BRANCHES, PRODUCTS } from '../data';

export type TransferPayload = {
	product_id: number;
	from_branch_id: number;
	to_branch_id: number;
	quantity: number;
	note: string | null;
};

export type Transfer = TransferPayload & { id: number; status: 'in_transit' };

export type ValidationErrors = Partial<Record<keyof TransferPayload, string[]>>;

/** El servidor respondió con un error (422 o 409). */
export class ApiError extends Error {
	readonly status: 422 | 409;
	readonly errors: ValidationErrors;

	constructor(status: 422 | 409, errors: ValidationErrors = {}) {
		super(status === 409 ? 'No hay stock suficiente en la sucursal de origen.' : 'Revisa los datos del formulario.');
		this.status = status;
		this.errors = errors;
	}
}

/** No llegó la respuesta. Ojo: el servidor pudo haber procesado la petición igual. */
export class NetworkError extends Error {
	constructor() {
		super('No se pudo contactar al servidor.');
	}
}

/** Stock simulado del servidor, por "producto:sucursal". */
const stock = new Map<string, number>([
	['1:1', 40],
	['1:2', 5],
	['2:1', 4],
	['3:1', 120],
	['3:3', 30],
]);
const transfersByKey = new Map<string, Transfer>();
let nextId = 1;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function validate(payload: TransferPayload): ValidationErrors {
	const errors: ValidationErrors = {};
	const product = PRODUCTS.find((item) => item.id === payload.product_id);
	const origin = BRANCHES.find((item) => item.id === payload.from_branch_id);
	const destination = BRANCHES.find((item) => item.id === payload.to_branch_id);

	if (!product) errors.product_id = ['El producto no existe.'];
	else if (product.isSerialized) errors.product_id = ['Los productos con serie no se trasladan por cantidad.'];

	if (!destination) errors.to_branch_id = ['La sucursal de destino no existe.'];
	else if (destination.id === origin?.id) errors.to_branch_id = ['El destino debe ser distinto del origen.'];
	else if (destination.subsidiary !== origin?.subsidiary) errors.to_branch_id = ['El destino debe ser de la misma filial.'];

	if (!Number.isInteger(payload.quantity) || payload.quantity <= 0) errors.quantity = ['La cantidad debe ser un entero mayor que cero.'];
	if (payload.note !== null && payload.note.length > 200) errors.note = ['La nota admite hasta 200 caracteres.'];

	return errors;
}

/**
 * Simula POST /api/branches/{from_branch_id}/transfers.
 * No modifiques esta función: es "el servidor".
 */
export async function createTransfer(payload: TransferPayload, idempotencyKey: string): Promise<Transfer> {
	await wait(1000);

	const alreadyCreated = transfersByKey.get(idempotencyKey);
	if (alreadyCreated) return alreadyCreated;

	const errors = validate(payload);
	if (Object.keys(errors).length > 0) throw new ApiError(422, errors);

	const stockKey = `${payload.product_id}:${payload.from_branch_id}`;
	const available = stock.get(stockKey) ?? 0;
	if (available < payload.quantity) throw new ApiError(409);

	stock.set(stockKey, available - payload.quantity);
	const transfer: Transfer = { ...payload, id: nextId++, status: 'in_transit' };
	transfersByKey.set(idempotencyKey, transfer);

	// A veces la respuesta se pierde en el camino, aunque el traslado ya se creó.
	if (Math.random() < 0.3) throw new NetworkError();

	return transfer;
}
