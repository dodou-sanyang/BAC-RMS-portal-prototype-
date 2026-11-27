import seedData from './seedData.json';
import { ZoneLedger, CouncilSettings } from '../types';
import { normalizeCouncilSettings } from '../utils/valuation';

export const initialZones: ZoneLedger = seedData.zones as unknown as ZoneLedger;
export const initialSettings: CouncilSettings = normalizeCouncilSettings(
  seedData.settings as unknown as Partial<CouncilSettings>
);

