import { defineUi } from '@divbelt/plugin-api/ui';
import { CalculatorPage } from './CalculatorPage';
import { OddsPanel } from './OddsPanel';
import { SimulatorPage } from './SimulatorPage';

export default defineUi({
  id: 'crafting',
  panels: { odds: OddsPanel },
  pages: { simulator: SimulatorPage, calculator: CalculatorPage },
});
