import { defineUi } from '@divbelt/plugin-api/ui';
import { CampaignPage } from './CampaignPage';
import { CampaignPanel } from './CampaignPanel';

export default defineUi({
  id: 'campaign',
  panels: { panel: CampaignPanel },
  pages: { campaign: CampaignPage },
});
