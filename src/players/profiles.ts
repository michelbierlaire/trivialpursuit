export interface PlayerProfile {
  readonly id: string;
  readonly name: string;
  readonly team?: boolean;
}
function validate(value: string): void {
  if (!value.trim())
    throw Error("Expected a nonblank profile identifier or name");
}
export function createProfile(
  id: string,
  name: string,
  team?: boolean,
): PlayerProfile {
  validate(id);
  validate(name);
  return Object.freeze({ id, name, ...(team === undefined ? {} : { team }) });
}
export function renameProfile(
  profile: PlayerProfile,
  name: string,
): PlayerProfile {
  validate(name);
  return Object.freeze({ ...profile, name });
}
