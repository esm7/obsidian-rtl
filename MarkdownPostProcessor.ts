import { MarkdownPostProcessorContext } from 'obsidian';
import { Direction, hasRtlChar } from './direction.util';

// Try to detect if the postprocessor was asked to render an export, which seems to be the only case on which
// the post processor is called with a top-level Markdown Preview View div.
// In this case, we must add the relevant document direction class to that element, because no one else will.
function detectExport(el: HTMLElement, ctx: MarkdownPostProcessorContext, setPreviewDirection: SetPreviewDirection) {
	if (el?.classList && el.classList?.contains('markdown-preview-view')) {
		setPreviewDirection(ctx.sourcePath, el as HTMLDivElement);
	}
}

type SetPreviewDirection = (path: string, markdownPreviewElement: HTMLDivElement) => void;

function applyMixedContentRTL(el: HTMLElement) {
	const elements = el.querySelectorAll('p, li, h1, h2, h3, h4, h5, h6, td, th, blockquote');
	for (const element of elements) {
		if (hasRtlChar(element.textContent || '')) {
			(element as HTMLElement).setAttribute('dir', 'rtl');
		}
	}
}

/*
 * This Markdown post-processor handles the Reading view and other rendered components of notes.
 * It detects the direction for each node individually and adds corresponding CSS classes that are
 * later referenced in styles.css.
 */
export const autoDirectionPostProcessor = (
	el: HTMLElement,
	ctx: MarkdownPostProcessorContext,
	autoRTLForMixedContent: boolean,
	setPreviewDirection: SetPreviewDirection,
) => {
	detectExport(el, ctx, setPreviewDirection);
	if (autoRTLForMixedContent) {
		applyMixedContentRTL(el);
	}
}

