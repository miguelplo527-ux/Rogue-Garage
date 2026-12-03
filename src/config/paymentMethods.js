export const PAYMENT_METHODS = [
  {
    id: 'nequi',
    label: 'Nequi',
    accountLabel: 'Número Nequi',
    accountValue: import.meta.env.VITE_NEQUI_NUMBER || '3054252652',
    holderName: import.meta.env.VITE_PAYMENT_HOLDER || 'Rogue Garage',
    instructions: 'Envía el valor exacto por Nequi e indica la referencia del pedido en el mensaje o comprobante.',
  },
  {
    id: 'daviplata',
    label: 'Daviplata',
    accountLabel: 'Número Daviplata',
    accountValue: import.meta.env.VITE_DAVIPLATA_NUMBER || '3054252652',
    holderName: import.meta.env.VITE_PAYMENT_HOLDER || 'Rogue Garage',
    instructions: 'Transfiere el valor exacto por Daviplata y envíanos el comprobante con tu referencia.',
  },
  // Para agregar más métodos después, solo agrega otro objeto aquí:
  // {
  //   id: 'bancolombia',
  //   label: 'Transferencia Bancolombia',
  //   accountLabel: 'Cuenta de ahorros',
  //   accountValue: '000-000000-00',
  //   holderName: 'Rogue Garage',
  //   instructions: 'Realiza la transferencia y comparte el comprobante.',
  // },
];

export const DEFAULT_PAYMENT_METHOD = PAYMENT_METHODS[0]?.label || 'Nequi';