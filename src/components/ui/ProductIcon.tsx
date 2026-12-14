import type { IconeProduto } from '../../types/bakery.ts';

interface ProductIconProps {
  icone: IconeProduto;
  className?: string;
}

export function ProductIcon({
  icone,
  className = 'h-5 w-5',
}: ProductIconProps) {
  switch (icone) {
    case 'pao_frances':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M4 14.5C4 10.6 7.5 7.5 12 7.5C16.5 7.5 20 10.6 20 14.5C20 16.4 18.4 17.5 16.4 17.5H7.6C5.6 17.5 4 16.4 4 14.5Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M8.5 10.2L10.3 13" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M12 9.4L13.6 12.6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M15.4 10.2L16.7 12.6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'pao_queijo':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="9.2" cy="14.5" r="3.6" stroke="currentColor" strokeWidth="1.8" />
          <circle cx="15.2" cy="14.5" r="3.4" stroke="currentColor" strokeWidth="1.8" />
          <circle cx="12.2" cy="9.2" r="3.3" stroke="currentColor" strokeWidth="1.8" />
        </svg>
      );
    case 'tapioca':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M4.5 15.5C4.5 10.8 8 7.5 12 7.5C16 7.5 19.5 10.8 19.5 15.5H4.5Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M6.5 15.5C8 17 16 17 17.5 15.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="10.5" cy="12" r="0.8" fill="currentColor" />
          <circle cx="13.8" cy="12.5" r="0.8" fill="currentColor" />
        </svg>
      );
    case 'misto':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M5 10.5L12 5.5L19 10.5H5Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M5.5 13.5H18.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M5 16.5H19V18H5V16.5Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
      );
    case 'coxinha':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M12 4.5C12 4.5 17.8 11.2 17.8 14.8C17.8 17.8 15.2 19.5 12 19.5C8.8 19.5 6.2 17.8 6.2 14.8C6.2 11.2 12 4.5 12 4.5Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'enroladinho':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="4.5" y="8" width="15" height="8" rx="4" stroke="currentColor" strokeWidth="1.8" />
          <path d="M8.5 8.5L10.5 15.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M13.5 8.5L15.5 15.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'pao_doce':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="7" stroke="currentColor" strokeWidth="1.8" />
          <circle cx="12" cy="12" r="2.6" stroke="currentColor" strokeWidth="1.8" />
          <path d="M12 6.8V8.2M16.5 10L15.2 10.6M8 14.5L9.2 13.8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case 'bolo':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M5 12.5C5 10.2 8 8.5 12 8.5C16 8.5 19 10.2 19 12.5V16.8C19 17.5 18.4 18 17.6 18H6.4C5.6 18 5 17.5 5 16.8V12.5Z" stroke="currentColor" strokeWidth="1.8" />
          <path d="M5 13.5C7 14.6 9 12.5 12 13.8C15 15 17 12.6 19 13.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="12" cy="6.2" r="1.3" stroke="currentColor" strokeWidth="1.6" />
        </svg>
      );
    case 'croissant':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M4.5 15.5C5.2 10.8 8.4 8 12 8C15.6 8 18.8 10.8 19.5 15.5C19.6 16.4 18.7 17 17.9 16.7L15.2 15.7C13.1 14.9 10.9 14.9 8.8 15.7L6.1 16.7C5.3 17 4.4 16.4 4.5 15.5Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M9.5 8.6L8.8 15.4M14.5 8.6L15.2 15.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'queijo':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M4.5 12.5L15.5 6.5L19.5 12.5V17.5H4.5V12.5Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M4.5 12.5H19.5" stroke="currentColor" strokeWidth="1.6" />
          <circle cx="9.2" cy="15" r="1.1" fill="currentColor" />
          <circle cx="14.2" cy="14.6" r="1.3" fill="currentColor" />
        </svg>
      );
    case 'presunto':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="4.5" y="7.5" width="15" height="9" rx="2.5" stroke="currentColor" strokeWidth="1.8" />
          <path d="M7.5 10.8H16.5M7.5 13.5H14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'cafe':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M5 10H16V15C16 17.2 14.2 19 12 19H9C6.8 19 5 17.2 5 15V10Z" stroke="currentColor" strokeWidth="1.8" />
          <path d="M16 11.5H18C19.1 11.5 20 12.4 20 13.5C20 14.6 19.1 15.5 18 15.5H16" stroke="currentColor" strokeWidth="1.8" />
          <path d="M8.5 6.5C8.5 5.7 9.2 5.2 9.2 4.5M12 6.5C12 5.7 12.7 5.2 12.7 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case 'suco':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M7 8H17L15.6 19H8.4L7 8Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M13 8L15 4.5H17.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M8 12.5H16" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      );
    case 'torrada':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M6.5 9.5C5.2 9.5 4.5 8.5 5 7.3C5.6 5.9 8.2 5 12 5C15.8 5 18.4 5.9 19 7.3C19.5 8.5 18.8 9.5 17.5 9.5V17.5C17.5 18.3 16.8 19 16 19H8C7.2 19 6.5 18.3 6.5 17.5V9.5Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M9.5 12L14.5 16M14.5 12L9.5 16" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );
    case 'farinha':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M7 8.5H17L18.5 18C18.6 18.8 18 19.5 17.2 19.5H6.8C6 19.5 5.4 18.8 5.5 18L7 8.5Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M8.5 8.5L7.5 5.5H16.5L15.5 8.5" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
          <circle cx="12" cy="14" r="1.4" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      );
  }
}
