'use client';

import Image from 'next/image';
import { useMemo, useState } from 'react';
import { ProductNormalized } from '@/utils/normalizers/product';
import { getStrapiMediaUrl } from '@/utils/strapiMedia';
import styles from './styles.module.scss';
import { useCartStore } from '@/store/cart';

interface ProductDetailProps {
  product: ProductNormalized;
}

function toCurrency(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value);
}

function uniqueStrings(values: Array<string | undefined>): string[] {
  return [...new Set(values.filter((value): value is string => Boolean(value)))];
}

export default function ProductDetail({ product }: ProductDetailProps) {
  const addItem = useCartStore((state) => state.addItem);
  const variants = product.variants;
  const colors = uniqueStrings(variants.map((variant) => variant.cor));
  const sizes = uniqueStrings(variants.map((variant) => variant.tamanho));

  const [selectedColor, setSelectedColor] = useState<string>(colors[0] || '');
  const [selectedSize, setSelectedSize] = useState<string>(sizes[0] || '');
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [zoomPoint, setZoomPoint] = useState({ x: 50, y: 50 });
  const [isZooming, setIsZooming] = useState(false);
  const [addedFeedback, setAddedFeedback] = useState(false);

  const availableSizes = useMemo(() => {
    if (!selectedColor) return sizes;
    return sizes.filter((size) =>
      variants.some(
        (variant) => variant.tamanho === size && variant.cor === selectedColor,
      ),
    );
  }, [selectedColor, sizes, variants]);

  const availableColors = useMemo(() => {
    if (!selectedSize) return colors;
    return colors.filter((color) =>
      variants.some(
        (variant) => variant.cor === color && variant.tamanho === selectedSize,
      ),
    );
  }, [selectedSize, colors, variants]);

  const selectedVariant = useMemo(() => {
    if (variants.length === 0) return undefined;

    return variants.find(
      (variant) =>
        (!selectedColor || variant.cor === selectedColor) &&
        (!selectedSize || variant.tamanho === selectedSize),
    );
  }, [selectedColor, selectedSize, variants]);

  const galleryImages = useMemo(() => {
    if (selectedVariant && selectedVariant.images.length > 0) {
      return selectedVariant.images;
    }
    return product.images;
  }, [product.images, selectedVariant]);

  const activeImageIndex = Math.min(
    selectedImageIndex,
    Math.max(0, galleryImages.length - 1),
  );
  const selectedImage = galleryImages[activeImageIndex] ?? galleryImages[0];
  const displayPrice = selectedVariant?.price ?? product.price;
  const displaySalePrice = selectedVariant?.salePrice ?? product.salePrice;
  const displayStock = selectedVariant?.stock ?? product.stock;
  const requiresColor = colors.length > 0 && !selectedColor;
  const requiresSize = sizes.length > 0 && !selectedSize;
  const outOfStock = typeof displayStock === 'number' && displayStock <= 0;
  const invalidVariantSelection = variants.length > 0 && !selectedVariant;
  const canAddToCart =
    !requiresColor && !requiresSize && !outOfStock && !invalidVariantSelection;

  function onImageMouseMove(event: React.MouseEvent<HTMLDivElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - bounds.left) / bounds.width) * 100;
    const y = ((event.clientY - bounds.top) / bounds.height) * 100;
    setZoomPoint({
      x: Math.max(0, Math.min(100, x)),
      y: Math.max(0, Math.min(100, y)),
    });
  }

  function hasHtmlContent(content?: string): boolean {
    if (!content) return false;
    return /<\/?[a-z][\s\S]*>/i.test(content);
  }

  function onSelectColor(color: string) {
    setSelectedColor(color);

    if (
      selectedSize &&
      !variants.some(
        (variant) => variant.cor === color && variant.tamanho === selectedSize,
      )
    ) {
      setSelectedSize('');
    }
  }

  function onSelectSize(size: string) {
    setSelectedSize(size);

    if (
      selectedColor &&
      !variants.some(
        (variant) => variant.tamanho === size && variant.cor === selectedColor,
      )
    ) {
      setSelectedColor('');
    }
  }

  function handleAddToCart() {
    if (!canAddToCart) return;

    addItem(
      {
        productId: product.id,
        documentId: product.documentId,
        slug: product.slug,
        name: product.name,
        imageUrl: selectedImage?.url,
        unitPrice: displayPrice,
        stock: displayStock,
        selectedColor:
          (selectedVariant?.cor ?? selectedColor) || undefined,
        selectedSize:
          (selectedVariant?.tamanho ?? selectedSize) || undefined,
        variantId: selectedVariant?.id,
      },
      1,
    );

    setAddedFeedback(true);
    window.setTimeout(() => {
      setAddedFeedback(false);
    }, 1200);
  }

  const addToCartLabel = outOfStock
    ? 'Indisponivel'
    : requiresColor || requiresSize || invalidVariantSelection
      ? 'Selecione as opcoes'
      : addedFeedback
        ? 'Adicionado'
        : 'Adicionar ao carrinho';

  return (
    <section className={`${styles.section} main-grid`}>
      <div className={styles.gallery}>
        <div
          className={styles.mainImage}
          onMouseMove={onImageMouseMove}
          onMouseEnter={() => setIsZooming(true)}
          onMouseLeave={() => setIsZooming(false)}
        >
          {selectedImage ? (
            <Image
              src={getStrapiMediaUrl(selectedImage.url)}
              alt={selectedImage.alternativeText || product.name}
              width={900}
              height={900}
              unoptimized
              className={`${styles.imageFile} ${isZooming ? styles.zoomed : ''}`}
              style={{ transformOrigin: `${zoomPoint.x}% ${zoomPoint.y}%` }}
            />
          ) : (
            <div className={styles.imagePlaceholder}>Sem imagem</div>
          )}
        </div>

        {galleryImages.length > 1 && (
          <div className={styles.thumbs}>
            {galleryImages.map((image, index) => (
              <button
                type="button"
                key={`${image.id || index}-${image.url}`}
                className={`${styles.thumbButton} ${activeImageIndex === index ? styles.thumbActive : ''}`}
                onClick={() => setSelectedImageIndex(index)}
              >
                <Image
                  src={getStrapiMediaUrl(image.url)}
                  alt={image.alternativeText || `${product.name} ${index + 1}`}
                  width={120}
                  height={120}
                  unoptimized
                  className={styles.thumbImage}
                />
              </button>
            ))}
          </div>
        )}
      </div>

      <div className={styles.info}>
        <p className={styles.categoryPath}>
          {product.categoriaName || 'Categoria'}
          {product.subcategoriaName ? ` / ${product.subcategoriaName}` : ''}
        </p>
        <h1 className={styles.title}>{product.name}</h1>

        <div className={styles.price}>
          {displaySalePrice && (
            <span className={styles.oldPrice}>{toCurrency(displaySalePrice)}</span>
          )}
          <strong>{toCurrency(displayPrice)}</strong>
        </div>

        {typeof displayStock === 'number' && (
          <p className={styles.stock}>
            {displayStock > 0 ? `${displayStock} em estoque` : 'Sem estoque'}
          </p>
        )}



        {colors.length > 0 && (
          <div className={styles.filterGroup}>
            <h2>Cor</h2>
            <div className={styles.optionList}>
              {colors.map((color) => {
                const disabled = !availableColors.includes(color);

                return (
                  <button
                    key={color}
                    type="button"
                    disabled={disabled}
                    onClick={() => onSelectColor(color)}
                    className={`${styles.optionButton} ${selectedColor === color ? styles.optionActive : ''}`}
                  >
                    {color}
                  </button>
                );
              })}
            </div>
          </div>
        )}


        {sizes.length > 0 && (
          <div className={styles.filterGroup}>
            <h2>Tamanho</h2>
            <div className={styles.optionList}>
              {sizes.map((size) => {
                const disabled = !availableSizes.includes(size);
                const sizeLabel = size.replace('t-', '').toUpperCase()
                return (
                  <button
                    key={size}
                    type="button"
                    disabled={disabled}
                    onClick={() => onSelectSize(size)}
                    className={`${styles.optionButton} ${selectedSize === size ? styles.optionActive : ''}`}
                  >
                    {sizeLabel}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <button
          type="button"
          className={styles.addToCartButton}
          disabled={!canAddToCart}
          onClick={handleAddToCart}
        >
          {addToCartLabel}
        </button>

        {product.description && (
          <div className={styles.description}>
            <h2>Descricao</h2>
            {hasHtmlContent(product.description) ? (
              <div dangerouslySetInnerHTML={{ __html: product.description }} />
            ) : (
              <p>{product.description}</p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
