import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from './App';
import { loadSession, loadTransferOptions, loadTransfers, loadUsers, saveUser, signIn } from './api/laravel';
import type { Viewer } from './api/laravel';

vi.mock('./api/laravel', async (loadActual) => ({
	...await loadActual<typeof import('./api/laravel')>(),
	loadSession: vi.fn(),
	loadTransferOptions: vi.fn(),
	loadTransfers: vi.fn(),
	loadUsers: vi.fn(),
	saveUser: vi.fn(),
	signIn: vi.fn(),
}));

const operator: Viewer = {
	id: 1,
	name: 'Bruno',
	email: 'bruno@prueba.test',
	is_admin: false,
	can_transfer_stock: true,
};
const admin: Viewer = { ...operator, id: 3, name: 'Administración', email: 'admin@prueba.test', is_admin: true };
const branches = [{ id: 1, name: 'Macul', subsidiary: 'Norte' }, { id: 2, name: 'Providencia', subsidiary: 'Norte' }];

beforeEach(() => {
	vi.stubEnv('MODE', 'full');
	vi.mocked(loadTransferOptions).mockResolvedValue({
		branches,
		originBranchIds: [1],
		products: [{ id: 1, sku: 'MOU-185', name: 'Mouse Logitech' }],
	});
	vi.mocked(loadTransfers).mockResolvedValue({
		total: 1,
		current_page: 1,
		last_page: 1,
		data: [{
			id: 3, sku: 'MOU-185', product: 'Mouse Logitech', origin: 'Macul', destination: 'Providencia',
			quantity: 1, status: 'in_transit', created_at: '2026-12-04T17:39:47Z', note: 'Reposición',
		}],
	});
});

afterEach(() => {
	cleanup();
	vi.unstubAllEnvs();
	vi.resetAllMocks();
});

it('shows the assigned transit list after sign-in and hides user administration for operators', async () => {
	const user = userEvent.setup();
	vi.mocked(loadSession).mockResolvedValue(null);
	vi.mocked(signIn).mockResolvedValue(operator);
	render(<App />);

	await user.type(await screen.findByLabelText('Correo electrónico'), operator.email);
	await user.type(screen.getByLabelText('Contraseña'), 'sample-password');
	await user.click(screen.getByRole('button', { name: 'Ingresar' }));

	expect(await screen.findByText('#3 · MOU-185')).toBeTruthy();
	expect(screen.getByText('Reposición')).toBeTruthy();
	expect(vi.mocked(signIn)).toHaveBeenCalledWith(operator.email, 'sample-password');
	expect(screen.queryByRole('button', { name: 'Usuarios' })).toBeNull();
});

it('lets an administrator update an operator permission and branch assignment', async () => {
	const user = userEvent.setup();
	const employee = { ...operator, is_active: true, branch_ids: [1] };
	vi.mocked(loadSession).mockResolvedValue(admin);
	vi.mocked(loadUsers).mockResolvedValue({ users: [employee], branches });
	vi.mocked(saveUser).mockResolvedValue({ ...employee, can_transfer_stock: false, branch_ids: [1, 2] });
	render(<App />);

	await user.click(await screen.findByRole('button', { name: 'Usuarios' }));
	await user.click(await screen.findByRole('button', { name: 'Editar a Bruno' }));
	await user.click(screen.getByRole('checkbox', { name: 'Puede crear traslados' }));
	await user.click(screen.getByRole('checkbox', { name: /Providencia/ }));
	await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));

	expect(await screen.findByText('Cambios guardados.')).toBeTruthy();
	expect(vi.mocked(saveUser)).toHaveBeenCalledWith(expect.objectContaining({
		can_transfer_stock: false, branch_ids: [1, 2],
	}), employee.id);
	expect(screen.getByText('Solo consulta')).toBeTruthy();
});
