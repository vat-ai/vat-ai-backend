export class ConfirmReceiptDto {
  confirmed: boolean;
  corrections?: {
    store_name?: string;
    total_amount?: number;
    items?: Array<{ item_name: string; price: number; quantity: number }>;
  };
}
