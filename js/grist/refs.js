// Deux petites tables de correspondance pour lire des lignes et le texte d'une Référence.
export const rowsById = rows => new Map(rows.map(r => [r.id, r]));
export const visibleMap = (rows, column) => new Map(rows.map(r => [r.id, String(r[column] ?? '')]));
