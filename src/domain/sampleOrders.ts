import type { Order } from '../shared/schemas.ts';
import { generateId } from './id.ts';
import { evaluateOrderIssues, getLocalTodayIso } from './orderRules.ts';

export interface SampleMessagePreset {
  id: string;
  label: string;
  text: string;
}

export const SAMPLE_MESSAGE_PRESETS: SampleMessagePreset[] = [
  {
    id: 'baker-correction',
    label: 'Bakery + Flavor Change',
    text: `Hi Ama, it's Efua. I want 24 vanilla cupcakes and 1 small 6-inch cake for Saturday by 2pm. Deliver to East Legon near A&C Mall. Write "Happy Birthday Kojo" on the cake. Actually, make the cupcakes red velvet instead of vanilla please. Call me on 024 555 0192.`,
  },
  {
    id: 'caterer-ambiguous',
    label: 'Catering (Missing Date)',
    text: `Good afternoon, please I need 2 big trays of jollof rice with chicken and 30pcs spring rolls for Friday afternoon around 1pm. Pickup at Spintex. No pepper on 1 tray please.`,
  },
  {
    id: 'conflict-quantity',
    label: 'Conflicting Quantity',
    text: `Chale abeg put me down for 12 meatpies for tomorrow morning 9am pickup. Wait make it 20 or 15 I'm not sure yet I will text back. Name is Kwesi.`,
  },
];

export function createDemoOrder(now: Date = new Date()): Order {
  const orderId = generateId();
  const futureDate = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000);
  const dateIso = getLocalTodayIso(futureDate);
  const nowIso = now.toISOString();

  const order: Order = {
    id: orderId,
    customer_name: 'Efua Mensah (Sample)',
    customer_contact: '024 555 0192',
    source_text: SAMPLE_MESSAGE_PRESETS[0]!.text,
    summary: '24 red velvet cupcakes and 1 small 6-inch birthday cake for delivery to East Legon.',
    fulfillment_type: 'delivery',
    requested_date_text: 'Saturday',
    requested_date: dateIso,
    requested_time: '2:00 PM',
    confirmed_date: dateIso,
    confirmed_time: '2:00 PM',
    delivery_address: 'East Legon, near A&C Mall',
    special_instructions: ['Cake inscription: Happy Birthday Kojo'],
    status: 'confirmed',
    issues: [],
    items: [
      {
        id: generateId(),
        order_id: orderId,
        description: 'Cupcakes',
        quantity: 24,
        unit: 'pieces',
        variant: 'Red Velvet',
        notes: ['Replaced vanilla per customer update'],
        is_completed: true,
        needs_recheck: false,
      },
      {
        id: generateId(),
        order_id: orderId,
        description: 'Birthday Cake',
        quantity: 1,
        unit: 'cake',
        variant: '6-inch small',
        notes: ['Inscription: Happy Birthday Kojo'],
        is_completed: false,
        needs_recheck: false,
      },
    ],
    created_at: nowIso,
    updated_at: nowIso,
    confirmed_at: nowIso,
  };

  return {
    ...order,
    issues: evaluateOrderIssues(order, getLocalTodayIso(now)),
  };
}
