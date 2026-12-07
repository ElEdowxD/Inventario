export type Branch = { id: number; name: string; subsidiary: 'norte' | 'sur' };
export type Product = { id: number; sku: string; name: string; isSerialized: boolean };

export const BRANCHES: Branch[] = [
	{ id: 1, name: 'Macul', subsidiary: 'norte' },
	{ id: 2, name: 'Providencia', subsidiary: 'norte' },
	{ id: 3, name: 'Concepción', subsidiary: 'sur' },
];

export const PRODUCTS: Product[] = [
	{ id: 1, sku: 'MOU-185', name: 'Mouse inalámbrico Logitech M185', isSerialized: false },
	{ id: 2, sku: 'NB-5420', name: 'Notebook Dell Latitude 5420 reacondicionado', isSerialized: true },
	{ id: 3, sku: 'CAB-HDMI', name: 'Cable HDMI 2 m', isSerialized: false },
];
