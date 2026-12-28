import { File } from 'expo-file-system';

export async function pickPlanFile() {
  const picked = await File.pickFileAsync({});
  return picked.canceled ? null : picked.result;
}
