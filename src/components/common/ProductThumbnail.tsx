import { useEffect, useState } from 'react';
import { Package } from 'lucide-react';
import { isValidHttpUrl } from '@/src/utils/validation';

interface ProductThumbnailProps {
  imageUrl?: string;
  alt: string;
  size?: 'sm' | 'md' | 'lg';
}

export function ProductThumbnail({
  imageUrl,
  alt,
  size = 'sm',
}: ProductThumbnailProps) {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [imageUrl]);

  const cleanUrl = imageUrl?.trim() ?? '';
  const canRenderImage = Boolean(cleanUrl && !hasError && isValidHttpUrl(cleanUrl));

  const boxClasses =
    size === 'lg'
      ? 'h-16 w-16 sm:h-20 sm:w-20 rounded-xl'
      : size === 'md'
      ? 'h-11 w-11 rounded-xl'
      : 'h-10 w-10 rounded-lg';

  const iconClasses =
    size === 'lg' ? 'h-8 w-8' : 'h-5 w-5';

  if (canRenderImage) {
    return (
      <img
        src={cleanUrl}
        alt={alt}
        loading="lazy"
        onError={() => setHasError(true)}
        className={`${boxClasses} shrink-0 border border-[#E4ECE5] object-cover bg-[#F7F9F6]`}
      />
    );
  }

  return (
    <div
      className={`flex ${boxClasses} shrink-0 items-center justify-center bg-[#EAF3E5] border border-[#E4ECE5]/60 text-[#315F43]`}
    >
      <Package className={iconClasses} aria-hidden="true" />
    </div>
  );
}
