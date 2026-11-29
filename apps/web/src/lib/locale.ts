import { countryFromLocale } from '@tela/core'

/** Country assumed for phone numbers typed without a country code. */
export const LOCAL_COUNTRY = countryFromLocale(typeof navigator !== 'undefined' ? navigator.language : undefined)
