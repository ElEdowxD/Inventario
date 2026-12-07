import { ErrorMessage, Field, Form, Formik } from 'formik';
import type { FormikErrors } from 'formik';
import { useRef, useState } from 'react';
import * as yup from 'yup';
import { InventoryHttpError } from '../api/laravel';
import type { SendTransfer, TransferBranch, TransferProduct } from '../api/laravel';
import { ApiError } from '../api/transfers';
import type { Transfer, TransferPayload, ValidationErrors } from '../api/transfers';

interface Props {
	origin: TransferBranch;
	branches: TransferBranch[];
	products: TransferProduct[];
	sendTransfer: SendTransfer;
	onOriginLock: (locked: boolean) => void;
	onCreated?: (transfer: Transfer) => void;
}

type Values = { product_id: string; to_branch_id: string; quantity: number | ''; note: string };
type Attempt = { key: string; payload: TransferPayload };
type Feedback = { kind: 'success' | 'error' | 'retry'; message: string };

const initialValues: Values = { product_id: '', to_branch_id: '', quantity: '', note: '' };

function formErrors(errors: ValidationErrors): FormikErrors<Values> {
	return {
		product_id: errors.product_id?.[0],
		to_branch_id: errors.to_branch_id?.[0],
		quantity: errors.quantity?.[0],
		note: errors.note?.[0],
	};
}

export function CreateTransferForm({ origin, branches, products, sendTransfer, onOriginLock, onCreated }: Props) {
	const [feedback, setFeedback] = useState<Feedback | null>(null);
	const [sending, setSending] = useState(false);
	const attempt = useRef<Attempt | null>(null);
	const inFlight = useRef(false);

	const destinations = branches.filter(({ id, subsidiary }) => id !== origin.id && subsidiary === origin.subsidiary);
	const hasOptions = destinations.length > 0 && products.length > 0;
	const needsRetry = feedback?.kind === 'retry';
	const validation = yup.object({
		product_id: yup.string().required('Selecciona un producto.')
			.oneOf(products.map(({ id }) => String(id)), 'Selecciona un producto de la lista.'),
		to_branch_id: yup.string().required('Selecciona una sucursal de destino.')
			.oneOf(destinations.map(({ id }) => String(id)), 'Selecciona un destino válido para el origen.'),
		quantity: yup.number().required('Indica cuántas unidades quieres trasladar.')
			.typeError('Escribe un número entero.').integer('Escribe un número entero.')
			.min(1, 'La cantidad debe ser mayor que cero.').max(2147483647, 'La cantidad máxima es 2147483647.'),
		note: yup.string().max(200, 'La nota admite hasta 200 caracteres.'),
	});

	return (
		<Formik<Values> initialValues={initialValues} validationSchema={validation}
			onSubmit={async (values, helpers) => {
				if (inFlight.current) return;

				// Conservamos la clave y los datos originales hasta saber si el servidor registró el intento.
				const current = attempt.current ?? {
					key: crypto.randomUUID(),
					payload: {
						product_id: Number(values.product_id),
						from_branch_id: origin.id,
						to_branch_id: Number(values.to_branch_id),
						quantity: Number(values.quantity),
						note: values.note.trim() || null,
					},
				};
				attempt.current = current;
				inFlight.current = true;
				setSending(true);
				onOriginLock(true);
				setFeedback(null);

				try {
					const transfer = await sendTransfer(current.payload, current.key);
					attempt.current = null;
					helpers.resetForm();
					setFeedback({ kind: 'success', message: `Traslado #${transfer.id} registrado y en tránsito.` });
					onCreated?.(transfer);
				} catch (error) {
					if (error instanceof ApiError || error instanceof InventoryHttpError) {
						attempt.current = null;
						helpers.setErrors(formErrors(error.errors));
						setFeedback({ kind: 'error', message: error.status === 422
							? 'Revisa los campos indicados y vuelve a enviar.'
							: error.message });
					} else {
						setFeedback({ kind: 'retry', message: 'No recibimos confirmación. Reintenta para consultar el resultado del mismo traslado.' });
					}
				} finally {
					inFlight.current = false;
					setSending(false);
					onOriginLock(attempt.current !== null);
				}
			}}
		>
			{({ errors, touched, isSubmitting }) => (
				<Form noValidate aria-busy={sending}>
					{!hasOptions && <p>{destinations.length === 0
						? 'La sucursal activa no tiene otro destino en su filial.'
						: 'No hay productos disponibles para trasladar por cantidad.'}</p>}

					<fieldset disabled={sending || needsRetry || !hasOptions}>
						<div className="field">
							<label htmlFor="transfer-product">Producto</label>
							<Field as="select" id="transfer-product" name="product_id"
								aria-invalid={Boolean(touched.product_id && errors.product_id)} aria-describedby="transfer-product-error">
								<option value="">Selecciona un producto</option>
								{products.map(({ id, sku, name }) => <option key={id} value={id}>{sku} · {name}</option>)}
							</Field>
							<ErrorMessage name="product_id" component="p" className="field-error" id="transfer-product-error" />
						</div>
						<div className="field">
							<label htmlFor="transfer-destination">Sucursal de destino</label>
							<Field as="select" id="transfer-destination" name="to_branch_id"
								aria-invalid={Boolean(touched.to_branch_id && errors.to_branch_id)} aria-describedby="transfer-destination-error">
								<option value="">Selecciona un destino</option>
								{destinations.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
							</Field>
							<ErrorMessage name="to_branch_id" component="p" className="field-error" id="transfer-destination-error" />
						</div>
						<div className="field">
							<label htmlFor="transfer-quantity">Cantidad</label>
							<Field id="transfer-quantity" name="quantity" type="number" min="1" step="1"
								aria-invalid={Boolean(touched.quantity && errors.quantity)} aria-describedby="transfer-quantity-error" />
							<ErrorMessage name="quantity" component="p" className="field-error" id="transfer-quantity-error" />
						</div>
						<div className="field">
							<label htmlFor="transfer-note">Nota (opcional, hasta 200 caracteres)</label>
							<Field as="textarea" id="transfer-note" name="note" rows={3} maxLength={200}
								aria-invalid={Boolean(touched.note && errors.note)} aria-describedby="transfer-note-error" />
							<ErrorMessage name="note" component="p" className="field-error" id="transfer-note-error" />
						</div>
					</fieldset>

					<button className="button button-primary full-width" type="submit" disabled={sending || isSubmitting || !hasOptions}>
						{sending ? 'Guardando…' : needsRetry ? 'Reintentar traslado' : 'Crear traslado'}
					</button>
					{feedback && (
						<p className={feedback.kind === 'success' ? 'success' : 'field-error'}
							role={feedback.kind === 'success' ? 'status' : 'alert'}>{feedback.message}</p>
					)}
				</Form>
			)}
		</Formik>
	);
}
