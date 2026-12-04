import type { AppLayerProps } from '@divbelt/plugin-api/ui';
import { GuideDrawer } from './GuideDrawer';
import { TourLayer } from './TourLayer';

/** The tour and the guide drawer, drawn above every page of the app window. */
export function HelpLayer(props: AppLayerProps) {
  return (
    <>
      <TourLayer {...props} />
      <GuideDrawer {...props} />
    </>
  );
}
