import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import type { SendTransfer } from '../api/laravel';
import { ApiError, NetworkError } from '../api/transfers';
import type { Transfer } from '../api/transfers';
import { BRANCHES, PRODUCTS } from '../data';
import { CreateTransferForm } from './CreateTransferForm';

afterEach(cleanup);

async function fillForm(sendTransfer: SendTransfer, quantity = '6') {
	const user = userEvent.setup();
	const lockOrigin = vi.fn();
	render(<CreateTransferForm origin={BRANCHES[0]} branches={BRANCHES}
		products={PRODUCTS.filter((product) => !product.isSerialized)}
		sendTransfer={sendTransfer} onOriginLock={lockOrigin} />);
	await user.selectOptions(screen.getByLabelText('Producto'), '1');
	await user.selectOptions(screen.getByLabelText('Sucursal de destino'), '2');
	await user.type(screen.getByLabelText('Cantidad'), quantity);
	await user.type(screen.getByLabelText(/^Nota/), 'Reposición');
	return { user, lockOrigin };
}

it('validates integer quantities before calling the API', async () => {
	const send = vi.fn<SendTransfer>();
	const { user } = await fillForm(send, '1.5');
	await user.click(screen.getByRole('button', { name: 'Crear traslado' }));
	expect(await screen.findByText('Escribe un número entero.')).toBeTruthy();
	expect(send).not.toHaveBeenCalled();
});

it('places 422 errors beside the field and keeps the draft', async () => {
	const send = vi.fn<SendTransfer>().mockRejectedValueOnce(new ApiError(422, { quantity: ['Cantidad rechazada por el servidor.'] }));
	const { user } = await fillForm(send);
	await user.click(screen.getByRole('button', { name: 'Crear traslado' }));

	const quantity = screen.getByLabelText('Cantidad') as HTMLInputElement;
	expect(await screen.findByText('Cantidad rechazada por el servidor.')).toBeTruthy();
	expect(quantity.getAttribute('aria-describedby')).toBe('transfer-quantity-error');
	expect(quantity.value).toBe('6');
	expect((screen.getByLabelText(/^Nota/) as HTMLTextAreaElement).value).toBe('Reposición');
});

it('reuses the exact request on retry and resets the form only after confirmation', async () => {
	let confirm: (transfer: Transfer) => void = () => { throw new Error('El reintento todavía no comenzó.'); };
	const send = vi.fn<SendTransfer>()
		.mockRejectedValueOnce(new NetworkError())
		.mockImplementationOnce(() => new Promise((resolve) => { confirm = resolve; }));
	const { user, lockOrigin } = await fillForm(send);
	await user.click(screen.getByRole('button', { name: 'Crear traslado' }));
	const retry = await screen.findByRole('button', { name: 'Reintentar traslado' });
	expect(screen.queryByRole('status')).toBeNull();
	expect(lockOrigin).toHaveBeenLastCalledWith(true);

	await user.click(retry);
	expect(send).toHaveBeenCalledTimes(2);
	expect(send.mock.calls[1]).toEqual(send.mock.calls[0]);
	expect(screen.queryByRole('status')).toBeNull();

	confirm({ ...send.mock.calls[0][0], id: 17, status: 'in_transit' });
	expect((await screen.findByRole('status')).textContent).toMatch(/Traslado #17.*en tránsito/);
	expect((screen.getByLabelText('Cantidad') as HTMLInputElement).value).toBe('');
	expect(lockOrigin).toHaveBeenLastCalledWith(false);
});
