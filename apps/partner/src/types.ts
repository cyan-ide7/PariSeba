import { ParisevaApiClient } from '@pariseva/shared';
import { PartnerTranslations } from './i18n';

export type PartnerTab = 'jobs' | 'services' | 'schedule' | 'earnings' | 'profile';

export type RunAuthenticatedFn = <T>(
  operation: (client: ParisevaApiClient, accessToken: string) => Promise<T>,
) => Promise<T>;

export interface PartnerScreenBaseProps {
  t: PartnerTranslations;
  runAuthenticated: RunAuthenticatedFn;
  onError: (message: string) => void;
  onSuccess: (message: string) => void;
  clearBanners: () => void;
}
