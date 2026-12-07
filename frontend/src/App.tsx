import { useEffect, useState } from 'react';
import { InventoryHttpError, loadSession, signIn, signOut } from './api/laravel';
import type { Viewer } from './api/laravel';
import { TransferWorkspace } from './components/TransferWorkspace';
import { UsersPanel } from './components/UsersPanel';
import './styles.css';

function Brand() {
	return (
		<div className="brand">
			<span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
			<div><strong>Inventario</strong><span>Operaciones de sucursal</span></div>
		</div>
	);
}

function LoginScreen({ onSignIn, sessionError }: { onSignIn: (viewer: Viewer) => void; sessionError: boolean }) {
	const [email, setEmail] = useState('');
	const [password, setPassword] = useState('');
	const [error, setError] = useState('');
	const [pending, setPending] = useState(false);

	return (
		<main className="login-layout">
			<section className="login-cover">
				<Brand />
				<div className="login-cover-text">
					<h1>Inventario<br />entre sucursales</h1>
					<p>Registra los traslados y consulta lo que está en tránsito desde una sola vista.</p>
				</div>
			</section>
			<section className="login-panel animate-in" aria-labelledby="login-title">
				<div className="login-panel-inner">
					<h2 id="login-title">Iniciar sesión</h2>
					<p>Usa tu cuenta de inventario para acceder a tus sucursales.</p>
					{sessionError && <p className="feedback feedback-error" role="alert">No se pudo comprobar la sesión anterior.</p>}
					<form onSubmit={async (event) => {
						event.preventDefault();
						if (pending) return;
						setPending(true);
						setError('');
						try {
							onSignIn(await signIn(email, password));
						} catch (failure) {
							setError(failure instanceof InventoryHttpError
								? failure.errors.email?.[0] ?? failure.errors.password?.[0] ?? failure.message
								: 'No se pudo contactar al servidor. Intenta nuevamente.');
						} finally {
							setPending(false);
						}
					}}>
						<div className="field">
							<label htmlFor="login-email">Correo electrónico</label>
							<input id="login-email" type="email" autoComplete="username" placeholder="nombre@empresa.cl" required
								value={email} onChange={(event) => setEmail(event.target.value)} />
						</div>
						<div className="field">
							<label htmlFor="login-password">Contraseña</label>
							<input id="login-password" type="password" autoComplete="current-password" required
								value={password} onChange={(event) => setPassword(event.target.value)} />
						</div>
						{error && <p role="alert" className="feedback feedback-error">{error}</p>}
						<button className="button button-primary full-width" type="submit" disabled={pending}>
							{pending ? 'Ingresando…' : 'Ingresar'}
						</button>
					</form>
				</div>
			</section>
		</main>
	);
}

function InventoryDashboard({ viewer, closeSession, ending, sessionError }: {
	viewer: Viewer | null;
	closeSession?: () => void;
	ending?: boolean;
	sessionError?: boolean;
}) {
	const [view, setView] = useState<'transfers' | 'users'>('transfers');
	const usersOpen = viewer?.is_admin && view === 'users';

	return (
		<div className="app-shell">
			<aside className="sidebar">
				<Brand />
				<nav aria-label="Inventario">
					<button className="nav-link" type="button" aria-current={usersOpen ? undefined : 'page'} onClick={() => setView('transfers')}>
						<span className="nav-icon" aria-hidden="true">⇄</span> Traslados
					</button>
					{viewer?.is_admin && <button className="nav-link" type="button" aria-current={usersOpen ? 'page' : undefined} onClick={() => setView('users')}>
						<span className="nav-icon" aria-hidden="true">◉</span> Usuarios
					</button>}
				</nav>
				{viewer && (
					<div className="sidebar-account">
						<span className="account-mark" aria-hidden="true">{viewer.name.trim().slice(0, 1).toUpperCase()}</span>
						<div><strong>{viewer.name}</strong><span>{viewer.is_admin ? 'Administrador' : 'Operador'}</span></div>
					</div>
				)}
			</aside>
			<main className="workspace">
				<header className="workspace-header">
					<div>
						<p className="workspace-context">{viewer ? 'Operaciones' : 'Modo simulado'}</p>
						<h1>{usersOpen ? 'Usuarios' : 'Traslados de stock'}</h1>
					</div>
					{viewer && <button className="button button-secondary" type="button" onClick={closeSession} disabled={ending}>
						{ending ? 'Cerrando…' : 'Cerrar sesión'}
					</button>}
				</header>
				{sessionError && <p role="alert" className="feedback feedback-error">No se pudo cerrar la sesión. Intenta de nuevo.</p>}
				{/* El formulario queda montado para conservar un intento pendiente si el administrador cambia de vista. */}
				<div hidden={Boolean(usersOpen)}>
					<TransferWorkspace live={Boolean(viewer)} canCreate={viewer?.can_transfer_stock ?? true} />
				</div>
				{usersOpen && <UsersPanel />}
			</main>
		</div>
	);
}

function ConnectedInventory() {
	const [viewer, setViewer] = useState<Viewer | null>();
	const [sessionError, setSessionError] = useState(false);
	const [ending, setEnding] = useState(false);

	useEffect(() => {
		const controller = new AbortController();
		loadSession(controller.signal).then((profile) => {
			if (!controller.signal.aborted) setViewer(profile);
		}).catch(() => {
			if (controller.signal.aborted) return;
			setSessionError(true);
			setViewer(null);
		});
		return () => controller.abort();
	}, []);

	async function closeSession() {
		setEnding(true);
		setSessionError(false);
		try {
			await signOut();
			setViewer(null);
		} catch {
			setSessionError(true);
		} finally {
			setEnding(false);
		}
	}

	if (viewer === undefined) return <main className="app-loading" role="status">Comprobando sesión…</main>;
	if (viewer === null) return <LoginScreen sessionError={sessionError} onSignIn={(profile) => {
		setSessionError(false);
		setViewer(profile);
	}} />;

	return <InventoryDashboard key={viewer.id} viewer={viewer} closeSession={closeSession} ending={ending} sessionError={sessionError} />;
}

export function App() {
	return import.meta.env.MODE === 'full' ? <ConnectedInventory /> : <InventoryDashboard viewer={null} />;
}
