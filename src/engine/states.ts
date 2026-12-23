// The one state of each order (SPEC.md section 5.2).

export type ShipmentState = 'awb_cancelled' | 'in_transit' | 'delivered' | 'rto' | 'lost';
export type OrderState = ShipmentState | 'cancelled' | 'awaiting_awb';

export interface ShipmentForState {
  state: ShipmentState;
  /** When the AWB was made. */
  created_at: string | Date | null;
}

const madeAt = (shipment: ShipmentForState) => (shipment.created_at ? new Date(shipment.created_at).getTime() : 0);

/** The newest AWB that is not cancelled decides (O5). */
export function liveShipment<T extends ShipmentForState>(shipments: T[]): T | undefined {
  return shipments
    .filter((shipment) => shipment.state !== 'awb_cancelled')
    .reduce<T | undefined>((newest, shipment) => (!newest || madeAt(shipment) > madeAt(newest) ? shipment : newest), undefined);
}

export function orderState(cancelledInShopify: boolean, shipments: ShipmentForState[]): OrderState {
  const live = liveShipment(shipments);
  if (live) return live.state;
  // An AWB that was made and cancelled comes first, so its fee and refund are counted (B33).
  if (shipments.length > 0) return 'awb_cancelled';
  return cancelledInShopify ? 'cancelled' : 'awaiting_awb';
}
