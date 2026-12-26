// The audit log in plain words.
const ACTIONS: Record<string, string> = {
  sign_in: 'Signed in', view_as: 'Opened the seller’s panel', export: 'Downloaded a file', create_seller: 'Created the seller', change_setup: 'Changed the setup',
  delete_test_seller: 'Deleted the test seller', first_pull: 'Started the first data pull', refresh_now: 'Asked for a refresh', unlock_login: 'Unlocked the login', add_team_login: 'Added a team login',
  change_team_login: 'Changed a team login', change_status_table: 'Changed the AiShyp status table', change_setting: 'Changed a setting for all sellers',
};
export const actionWords = (action: string) => ACTIONS[action] ?? action;

const plain = (value: unknown): string => {
  if (value === null || value === undefined || value === '') return 'empty';
  if (Array.isArray(value)) return value.map(plain).join(', ') || 'empty';
  if (typeof value === 'object') return Object.entries(value).map(([key, inner]) => `${key.replaceAll('_', ' ')} ${plain(inner)}`).join(', ');
  return String(value);
};

/** One line per change, with the old and the new value (B18). */
export function detailWords(action: string, detail: unknown): string[] {
  if (detail === null || typeof detail !== 'object') return [];
  const { changes, ...rest } = detail as { changes?: { field: string; from: unknown; to: unknown }[] } & Record<string, unknown>;
  if (Array.isArray(changes)) {
    return changes.map(({ field, from, to }) => (to === 'replaced' || to === 'removed' ? `${field.replaceAll('_', ' ')}: ${to}` : `${field.replaceAll('_', ' ')}: ${plain(from)} to ${plain(to)}`));
  }
  if (action === 'export') return [String(rest.file_name ?? '')].filter(Boolean);
  if (action === 'create_seller') return ['display_name', 'shopify_store', 'went_live_on'].map((key) => `${key.replaceAll('_', ' ')}: ${plain(rest[key])}`);
  return Object.entries(rest).filter(([, value]) => value !== null && value !== undefined).map(([key, value]) => `${key.replaceAll('_', ' ')}: ${plain(value)}`);
}
