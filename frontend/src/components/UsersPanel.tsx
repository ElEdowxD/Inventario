import { useEffect, useState } from 'react';
import { InventoryHttpError, loadUsers, saveUser } from '../api/laravel';
import type { InventoryUser, TransferBranch, UserDraft, UserList } from '../api/laravel';

function initialDraft(user?: InventoryUser): UserDraft {
	return {
		name: user?.name ?? '',
		email: user?.email ?? '',
		password: '',
		is_active: user?.is_active ?? true,
		can_transfer_stock: user?.can_transfer_stock ?? false,
		branch_ids: user?.branch_ids ?? [],
	};
}

function UserEditor({ user, branches, onSaved }: {
	user?: InventoryUser;
	branches: TransferBranch[];
	onSaved: (saved: InventoryUser) => void;
}) {
	const [draft, setDraft] = useState(() => initialDraft(user));
	const [errors, setErrors] = useState<Record<string, string[]>>({});
	const [error, setError] = useState('');
	const [pending, setPending] = useState(false);

	function update<K extends keyof UserDraft>(field: K, value: UserDraft[K]) {
		setDraft((current) => ({ ...current, [field]: value }));
	}

	const branchError = errors.branch_ids?.[0] ?? Object.entries(errors).find(([field]) => field.startsWith('branch_ids.'))?.[1][0];

	return (
		<section className="panel animate-in" aria-labelledby="user-editor-title">
			<header className="panel-header">
				<div>
					<h2 id="user-editor-title">{user ? 'Editar usuario' : 'Nuevo usuario'}</h2>
					<p>Define su acceso a las sucursales y a los traslados.</p>
				</div>
			</header>
			<form className="panel-body" aria-busy={pending} onSubmit={async (event) => {
				event.preventDefault();
				if (pending) return;
				setError('');
				setErrors({});
				setPending(true);
				try {
					const saved = await saveUser(draft, user?.id);
					setDraft(initialDraft(saved));
					onSaved(saved);
				} catch (failure) {
					if (failure instanceof InventoryHttpError) {
						setErrors(failure.errors);
						setError(failure.status === 422 ? 'Revisa los campos indicados.' : failure.message);
					} else {
						setError('No se pudo guardar el usuario. Intenta nuevamente.');
					}
				} finally {
					setPending(false);
				}
			}}>
				<fieldset disabled={pending}>
					<div className="field">
						<label htmlFor="user-name">Nombre</label>
						<input id="user-name" value={draft.name} onChange={(event) => update('name', event.target.value)}
							required maxLength={100} aria-invalid={Boolean(errors.name)} aria-describedby="user-name-error" />
						{errors.name && <p id="user-name-error" className="field-error">{errors.name[0]}</p>}
					</div>
					<div className="field">
						<label htmlFor="user-email">Correo electrónico</label>
						<input id="user-email" type="email" value={draft.email} onChange={(event) => update('email', event.target.value)}
							required maxLength={255} aria-invalid={Boolean(errors.email)} aria-describedby="user-email-error" />
						{errors.email && <p id="user-email-error" className="field-error">{errors.email[0]}</p>}
					</div>
					<div className="field">
						<label htmlFor="user-password">{user ? 'Nueva contraseña (opcional)' : 'Contraseña temporal'}</label>
						<input id="user-password" type="password" autoComplete="new-password" value={draft.password}
							onChange={(event) => update('password', event.target.value)} required={!user} minLength={10} maxLength={72}
							aria-invalid={Boolean(errors.password)} aria-describedby={errors.password ? 'user-password-error' : 'password-length'} />
						{errors.password ? <p id="user-password-error" className="field-error">{errors.password[0]}</p>
							: <p className="field-hint" id="password-length">Como mínimo 10 caracteres.</p>}
					</div>

					<fieldset className="check-group">
						<legend>Acceso</legend>
						<label className="check-option"><input type="checkbox" checked={draft.is_active} onChange={(event) => update('is_active', event.target.checked)} /> Cuenta activa</label>
						<label className="check-option"><input type="checkbox" checked={draft.can_transfer_stock} onChange={(event) => update('can_transfer_stock', event.target.checked)} /> Puede crear traslados</label>
					</fieldset>
					<fieldset className="check-group">
						<legend>Sucursales asignadas</legend>
						{branches.map((branch) => (
							<label className="check-option" key={branch.id}>
								<input type="checkbox" checked={draft.branch_ids.includes(branch.id)} onChange={(event) => {
									update('branch_ids', event.target.checked ? [...draft.branch_ids, branch.id] : draft.branch_ids.filter((id) => id !== branch.id));
								}} />
								{branch.name}<span className="field-hint">{branch.subsidiary}</span>
							</label>
						))}
						{branchError && <p className="field-error">{branchError}</p>}
					</fieldset>
				</fieldset>
				{error && <p className="feedback feedback-error" role="alert">{error}</p>}
				<button className="button button-primary full-width" type="submit" disabled={pending}>
					{pending ? 'Guardando…' : user ? 'Guardar cambios' : 'Crear usuario'}
				</button>
			</form>
		</section>
	);
}

export function UsersPanel() {
	const [catalog, setCatalog] = useState<UserList | null>(null);
	const [selectedId, setSelectedId] = useState<number>();
	const [loadError, setLoadError] = useState(false);
	const [revision, setRevision] = useState(0);
	const [confirmation, setConfirmation] = useState('');

	useEffect(() => {
		const controller = new AbortController();
		loadUsers(controller.signal).then((data) => {
			if (!controller.signal.aborted) setCatalog(data);
		}).catch(() => {
			if (!controller.signal.aborted) setLoadError(true);
		});
		return () => controller.abort();
	}, [revision]);

	if (loadError) return <section className="panel panel-body">
		<p role="alert" className="feedback feedback-error">No se pudieron cargar los usuarios.</p>
		<button type="button" className="button button-secondary" onClick={() => {
			setLoadError(false);
			setRevision((current) => current + 1);
		}}>Volver a cargar</button>
	</section>;

	if (!catalog) return <p role="status" className="empty-state">Cargando usuarios…</p>;
	const namesByBranch = new Map(catalog.branches.map((branch) => [branch.id, branch.name]));
	const selected = catalog.users.find((user) => user.id === selectedId);

	return (
		<div className="workspace-grid users-grid">
			<section className="panel animate-in" aria-labelledby="user-list-title">
				<header className="panel-header">
					<div><h2 id="user-list-title">Cuentas de inventario</h2><p>Permisos y sucursales por usuario.</p></div>
					{selected && (
						<button className="button button-secondary" type="button" onClick={() => {
							setSelectedId(undefined);
							setConfirmation('');
						}}>Nuevo usuario</button>
					)}
				</header>
				{confirmation && <p className="feedback feedback-success list-feedback" role="status">{confirmation}</p>}
				<div className="table-scroll">
					<table className="data-table users-table" aria-labelledby="user-list-title" role="table">
						<thead role="rowgroup"><tr role="row"><th scope="col">Usuario</th><th scope="col">Sucursales</th><th scope="col">Estado</th><th scope="col"><span className="visually-hidden">Acciones</span></th></tr></thead>
						<tbody role="rowgroup">
							{catalog.users.map((user) => (
								<tr key={user.id} className={user.id === selectedId ? 'selected-row' : undefined} role="row">
									<td role="cell"><strong>{user.name}</strong><span className="table-detail">{user.email}</span></td>
									<td role="cell"><span className="mobile-cell-label" aria-hidden="true">Sucursales</span>{user.branch_ids.map((id) => namesByBranch.get(id)).filter(Boolean).join(', ') || 'Sin asignar'}</td>
									<td role="cell"><span className={`status ${user.is_active ? 'status-active' : 'status-inactive'}`}>{user.is_active ? 'Activa' : 'Inactiva'}</span>
										<span className="table-detail">{user.is_admin ? 'Administrador' : user.can_transfer_stock ? 'Puede trasladar' : 'Solo consulta'}</span></td>
									<td role="cell">{!user.is_admin && <button type="button" className="button button-quiet" aria-label={`Editar a ${user.name}`} onClick={() => {
										setSelectedId(user.id);
										setConfirmation('');
									}}>Editar</button>}</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			</section>
			<UserEditor key={selected?.id ?? 'new'} user={selected} branches={catalog.branches} onSaved={(saved) => {
				const users = catalog.users.filter(({ id }) => id !== saved.id);
				setCatalog({ ...catalog, users: [...users, saved].sort((a, b) => a.name.localeCompare(b.name, 'es-CL')) });
				setSelectedId(saved.id);
				setConfirmation(selected ? 'Cambios guardados.' : 'Usuario creado.');
			}} />
		</div>
	);
}
