/**
 * Author: TAN LI JUN
 * Module: Module 1 - Account Management
 */

export const facultyCodes = Object.freeze({
  FOCS: 'WMR',
  FCCI: 'WKR',
  FAFB: 'WBR',
  FOET: 'WER',
  FOAS: 'WLR',
  FOBE: 'WAR',
  FSSH: 'WHR',
})

export function canSuggestUniversityId(id, faculty) {
  return /^\d{7,8}$/.test(id) && Object.hasOwn(facultyCodes, faculty)
}

export function formatUniversityId(id, faculty, useOriginal = false) {
  return !useOriginal && canSuggestUniversityId(id, faculty)
    ? `${id.slice(0, 2)}${facultyCodes[faculty]}${id.slice(2)}`
    : id
}
