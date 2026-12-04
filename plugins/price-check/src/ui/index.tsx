import { defineUi } from '@divbelt/plugin-api/ui';
import { PricePanel } from './PricePanel';
import { PricesPage } from './PricesPage';

export default defineUi({ id: 'price-check', panels: { result: PricePanel }, pages: { prices: PricesPage } });
