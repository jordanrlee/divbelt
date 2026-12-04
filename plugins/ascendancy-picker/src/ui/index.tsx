import { defineUi } from '@divbelt/plugin-api/ui';
import { CharactersPage } from './CharactersPage';
import { PickerPanel } from './PickerPanel';

export default defineUi({
  id: 'ascendancy-picker',
  panels: { picker: PickerPanel },
  pages: { characters: CharactersPage },
});
