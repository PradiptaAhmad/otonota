interface PaymentInput {
  subtotal: number;
  diskon: number;
  bayarTunai: number;
}

export function calculatePayment({ subtotal, diskon, bayarTunai }: PaymentInput) {
  const totalBayar = Math.max(0, subtotal - diskon);
  const kembalian = Math.max(0, bayarTunai - totalBayar);
  return { totalBayar, kembalian };
}
