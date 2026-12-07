import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { App } from './App';

it('filters destination branches by the active subsidiary and excludes serialized products', async () => {
	const user = userEvent.setup();
	render(<App />);
	const origin = screen.getByRole('combobox', { name: 'Sucursal activa' });
	expect(screen.getByRole('combobox', { name: 'Sucursal de destino' }).textContent).toContain('Providencia');
	expect(screen.getByRole('combobox', { name: 'Sucursal de destino' }).textContent).not.toContain('Concepción');
	expect(screen.getByRole('combobox', { name: 'Producto' }).textContent).not.toContain('NB-5420');

	await user.selectOptions(origin, '3');
	expect(screen.getByText('La sucursal activa no tiene otro destino en su filial.')).toBeTruthy();
	expect((screen.getByRole('button', { name: 'Crear traslado' }) as HTMLButtonElement).disabled).toBe(true);
});
