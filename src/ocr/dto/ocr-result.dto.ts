export class OcrExtractedData {
  store_name: string;
  business_number: string;
  transaction_date: string;
  total_amount: number;
  vat_amount: number;
  items: Array<{ item_name: string; price: number; quantity: number }>;
  confidence_score: number;
  raw_text: string;
}
