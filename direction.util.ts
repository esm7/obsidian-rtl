export type Direction = 'ltr' | 'rtl' | 'auto';
export const LTR_CLASS = 'is-ltr';
export const RTL_CLASS = 'is-rtl';
export const AUTO_CLASS = 'is-auto';

export const RTL_CHAR_REGEX = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

export function hasRtlChar(text: string): boolean {
	return RTL_CHAR_REGEX.test(text);
}

