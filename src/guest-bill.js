export const IVA_RATE = 19
// Leave room for all totals on the same page; jsPDF will not paginate text itself.
export const summaryFitsPage = (y, rowCount, bottom = 265) => y + 10 + rowCount * 9 <= bottom
export const conceptFitsPage = (y, lineCount, withTax, bottom = 270) => y + Math.max(7, lineCount * 5) + (withTax ? 7 : 0) + 5 <= bottom
export const billTotals = (items, paid = 0) => {
  const selected = items.filter(item => item.included)
  const subtotal = selected.reduce((sum, item) => sum + Number(item.quantity) * Number(item.price), 0)
  const iva = selected.reduce((sum, item) => sum + (item.iva ? Math.round(Number(item.quantity) * Number(item.price) * IVA_RATE / 100) : 0), 0)
  const total = subtotal + iva
  return { subtotal, iva, total, paid: Number(paid), balance: total - Number(paid) }
}

export const validBill = (items, paid) => {
  // The editor starts with an empty row so staff can begin typing. An untouched
  // row must not invalidate another completed concept on the same account.
  const selected = items.filter(item => item.included && (item.description.trim() || Number(item.price) !== 0))
  return selected.length > 0 && selected.every(item =>
    item.description.trim().length > 0 && item.description.length <= 160 &&
    Number.isInteger(Number(item.quantity)) && Number(item.quantity) > 0 && Number(item.quantity) <= 1000 &&
    Number.isSafeInteger(Number(item.price)) && Number(item.price) >= 0 &&
    (!item.iva || Number(item.rate ?? IVA_RATE) === IVA_RATE)
  ) && Number.isSafeInteger(billTotals(items, paid).total) && billTotals(items, paid).total > 0 && Number.isSafeInteger(Number(paid)) && Number(paid) >= 0
}
