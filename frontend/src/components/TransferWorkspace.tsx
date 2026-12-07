import { useEffect, useState } from 'react';
import { createLaravelTransfer, loadTransferOptions, loadTransfers } from '../api/laravel';
import type { TransitPage, TransitRow, TransferOptions } from '../api/laravel';
import { createTransfer } from '../api/transfers';
import type { Transfer } from '../api/transfers';
import { BRANCHES, PRODUCTS } from '../data';
import { CreateTransferForm } from './CreateTransferForm';

const demoOptions: TransferOptions = {
	branches: BRANCHES,
	originBranchIds: BRANCHES.map(({ id }) => id),
	products: PRODUCTS.filter(({ isSerialized }) => !isSerialized),
};
const dateFormat = new Intl.DateTimeFormat('es-CL', { dateStyle: 'medium', timeStyle: 'short' });

function demoRow(transfer: Transfer): TransitRow {
	const product = PRODUCTS.find(({ id }) => id === transfer.product_id);
	return {
		...transfer,
		sku: product?.sku ?? String(transfer.product_id),
		product: product?.name ?? 'Producto',
		origin: BRANCHES.find(({ id }) => id === transfer.from_branch_id)?.name ?? 'Sucursal de origen',
		destination: BRANCHES.find(({ id }) => id === transfer.to_branch_id)?.name ?? 'Sucursal de destino',
		created_at: new Date().toISOString(),
	};
}

export function TransferWorkspace({ live, canCreate }: { live: boolean; canCreate: boolean }) {
	const [options, setOptions] = useState<TransferOptions | null>(live ? null : demoOptions);
	const [originId, setOriginId] = useState<number>();
	const [originLocked, setOriginLocked] = useState(false);
	const [optionsFailed, setOptionsFailed] = useState(false);
	const [optionsAttempt, setOptionsAttempt] = useState(0);
	const [localRows, setLocalRows] = useState<TransitRow[]>([]);
	const [page, setPage] = useState(1);
	const [revision, setRevision] = useState(0);
	const [result, setResult] = useState<TransitPage>();
	const [listFailed, setListFailed] = useState(false);

	useEffect(() => {
		if (!live || !canCreate) return;
		const request = new AbortController();
		loadTransferOptions(request.signal).then((data) => {
			if (!request.signal.aborted) setOptions(data);
		}).catch(() => {
			if (!request.signal.aborted) setOptionsFailed(true);
		});
		return () => request.abort();
	}, [live, canCreate, optionsAttempt]);

	useEffect(() => {
		if (!live) return;
		const request = new AbortController();
		loadTransfers(page, request.signal).then((data) => {
			if (!request.signal.aborted) setResult(data);
		}).catch(() => {
			if (!request.signal.aborted) setListFailed(true);
		});
		return () => request.abort();
	}, [live, page, revision]);

	const origins = options?.branches.filter(({ id }) => options.originBranchIds.includes(id)) ?? [];
	const origin = origins.find(({ id }) => id === originId) ?? origins[0];
	const transfers = live ? result?.data : localRows;
	const total = live ? result?.total ?? 0 : localRows.length;

	function refreshList() {
		setListFailed(false);
		setRevision((previous) => previous + 1);
	}

	function registerConfirmed(transfer: Transfer) {
		if (live) {
			setPage(1);
			refreshList();
		} else {
			setLocalRows((rows) => [demoRow(transfer), ...rows]);
		}
	}

	return (
		<div className={canCreate ? 'workspace-grid' : 'workspace-grid workspace-grid-wide'}>
			<section className="panel animate-in" aria-labelledby="transit-heading">
				<header className="panel-header">
					<div>
						<h2 id="transit-heading">En tránsito</h2>
						<p>Movimientos de las sucursales a las que tienes acceso.</p>
					</div>
					{transfers && <span className="count" aria-label={`${total} en tránsito`}>{total}</span>}
				</header>
				{listFailed && (
					<div className="panel-body">
						<p className="feedback feedback-error" role="alert">No se pudieron actualizar los traslados.</p>
						<button type="button" className="button button-secondary" onClick={refreshList}>Volver a cargar</button>
					</div>
				)}
				{!transfers && !listFailed && <p className="empty-state" role="status">Cargando traslados…</p>}
				{transfers?.length === 0 && <p className="empty-state">Todavía no hay traslados en tránsito para tus sucursales.</p>}
				{transfers && transfers.length > 0 && (
					<div className="table-scroll">
						<table className="data-table transfers-table" aria-labelledby="transit-heading" role="table">
							<thead role="rowgroup"><tr role="row"><th scope="col">Traslado</th><th scope="col">Trayecto</th><th scope="col" className="number-cell">Unidades</th><th scope="col">Estado</th></tr></thead>
							<tbody role="rowgroup">
								{transfers.map((transfer) => (
									<tr key={transfer.id} role="row">
										<td role="cell">
											<strong>{transfer.product}</strong>
											<span className="table-detail">#{transfer.id} · {transfer.sku}</span>
											{transfer.note && <span className="table-detail note-detail">{transfer.note}</span>}
										</td>
										<td role="cell">
											<span className="route"><strong>{transfer.origin}</strong><span aria-label="hacia">→</span><strong>{transfer.destination}</strong></span>
											<time className="table-detail" dateTime={transfer.created_at}>{dateFormat.format(new Date(transfer.created_at))}</time>
										</td>
										<td className="number-cell" role="cell"><strong>{transfer.quantity}</strong><span className="mobile-cell-label" aria-hidden="true"> unid.</span></td>
										<td role="cell"><span className="status status-transit">En tránsito</span></td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				)}
				{live && result && result.last_page > 1 && (
					<div className="panel-footer">
						<span>Página {result.current_page} de {result.last_page}</span>
						<div className="inline-actions">
							<button className="button button-secondary" type="button" disabled={page <= 1} onClick={() => setPage(page - 1)}>Anterior</button>
							<button className="button button-secondary" type="button" disabled={page >= result.last_page} onClick={() => setPage(page + 1)}>Siguiente</button>
						</div>
					</div>
				)}
			</section>

			{canCreate && (
				<section className="panel create-panel animate-in" aria-labelledby="new-transfer-heading">
					<header className="panel-header"><div><h2 id="new-transfer-heading">Nuevo traslado</h2><p>Despacha unidades a otra sucursal de tu filial.</p></div></header>
					<div className="panel-body">
						{optionsFailed && (
							<>
								<p className="feedback feedback-error" role="alert">No se pudieron cargar las sucursales y los productos.</p>
								<button className="button button-secondary" type="button" onClick={() => {
									setOptionsFailed(false);
									setOptionsAttempt((current) => current + 1);
								}}>Volver a cargar</button>
							</>
						)}
						{!options && !optionsFailed && <p role="status">Cargando sucursales y productos…</p>}
						{options && !origin && <p>No tienes sucursales de origen asignadas.</p>}
						{options && origin && (
							<>
								<div className="field">
									<label htmlFor="origin-branch">Sucursal activa</label>
									<select id="origin-branch" value={origin.id} disabled={originLocked} onChange={(event) => setOriginId(Number(event.target.value))}>
										{origins.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
									</select>
								</div>
								<CreateTransferForm
									key={origin.id}
									origin={origin}
									branches={options.branches}
									products={options.products}
									sendTransfer={live ? createLaravelTransfer : createTransfer}
									onOriginLock={setOriginLocked}
									onCreated={registerConfirmed}
								/>
							</>
						)}
					</div>
				</section>
			)}
		</div>
	);
}
