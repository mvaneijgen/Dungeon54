export const rows = Array.from({ length: 5 }, (_, row) =>
  Array.from({ length: 5 }, (_, column) => row * 5 + column))

const cells = rows.flat()

export function cellIndex(id) {
  return cells.find(index => id === `cell-${index}`)
}

export function position(index) {
  return `Row ${Math.floor(index / 5) + 1}, column ${index % 5 + 1}`
}
