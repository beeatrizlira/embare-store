'use client';

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

const STORAGE_KEY = 'embare_cart_v1';

export interface CartItem {
  key: string;
  productId: number;
  documentId: string;
  slug?: string;
  name: string;
  imageUrl?: string;
  unitPrice: number;
  quantity: number;
  stock?: number;
  selectedColor?: string;
  selectedSize?: string;
  variantId?: number;
}

interface AddCartItemInput {
  productId: number;
  documentId: string;
  slug?: string;
  name: string;
  imageUrl?: string;
  unitPrice: number;
  stock?: number;
  selectedColor?: string;
  selectedSize?: string;
  variantId?: number;
}

interface CartStoreState {
  hydrated: boolean;
  items: CartItem[];
  drawerOpen: boolean;
  setHydrated: (value: boolean) => void;
  openDrawer: () => void;
  closeDrawer: () => void;
  toggleDrawer: () => void;
  addItem: (itemInput: AddCartItemInput, quantityToAdd?: number) => void;
  removeItem: (key: string) => void;
  setItemQuantity: (key: string, quantity: number) => void;
  increaseItemQuantity: (key: string) => void;
  decreaseItemQuantity: (key: string) => void;
  clearCart: () => void;
}

function clampQuantity(quantity: number, stock?: number): number {
  const minimum = Math.max(1, Math.floor(quantity));
  if (typeof stock !== 'number' || stock <= 0) return minimum;
  return Math.min(minimum, stock);
}

function makeCartItemKey(input: {
  documentId: string;
  variantId?: number;
  selectedColor?: string;
  selectedSize?: string;
}) {
  return [
    input.documentId,
    input.variantId || 'no-variant',
    input.selectedColor || 'no-color',
    input.selectedSize || 'no-size',
  ].join('|');
}

export const useCartStore = create<CartStoreState>()(
  persist(
    (set, get) => ({
      hydrated: false,
      items: [],
      drawerOpen: false,

      setHydrated: (value) => {
        set({ hydrated: value });
      },

      openDrawer: () => set({ drawerOpen: true }),

      closeDrawer: () => set({ drawerOpen: false }),

      toggleDrawer: () =>
        set((current) => ({ drawerOpen: !current.drawerOpen })),

      addItem: (itemInput, quantityToAdd = 1) => {
        const key = makeCartItemKey(itemInput);

        set((current) => {
          const existingItem = current.items.find((item) => item.key === key);

          let nextItems: CartItem[];

          if (existingItem) {
            const nextQuantity = clampQuantity(
              existingItem.quantity + quantityToAdd,
              existingItem.stock ?? itemInput.stock,
            );

            nextItems = current.items.map((item) =>
              item.key === key
                ? {
                    ...item,
                    quantity: nextQuantity,
                    unitPrice: itemInput.unitPrice,
                    stock: itemInput.stock,
                  }
                : item,
            );
          } else {
            nextItems = [
              ...current.items,
              {
                ...itemInput,
                key,
                quantity: clampQuantity(quantityToAdd, itemInput.stock),
              },
            ];
          }

          return {
            items: nextItems,
            drawerOpen: true,
          };
        });
      },

      removeItem: (key) => {
        set((current) => ({
          items: current.items.filter((item) => item.key !== key),
        }));
      },

      setItemQuantity: (key, quantity) => {
        set((current) => ({
          items: current.items
            .map((item) =>
              item.key === key
                ? {
                    ...item,
                    quantity: clampQuantity(quantity, item.stock),
                  }
                : item,
            )
            .filter((item) => item.quantity > 0),
        }));
      },

      increaseItemQuantity: (key) => {
        const item = get().items.find((cartItem) => cartItem.key === key);
        if (!item) return;
        get().setItemQuantity(key, item.quantity + 1);
      },

      decreaseItemQuantity: (key) => {
        const item = get().items.find((cartItem) => cartItem.key === key);
        if (!item) return;

        if (item.quantity <= 1) {
          get().removeItem(key);
          return;
        }

        get().setItemQuantity(key, item.quantity - 1);
      },

      clearCart: () => {
        set({ items: [] });
      },
    }),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        items: state.items,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHydrated(true);
      },
    },
  ),
);

export function useCartTotals() {
  const totalItems = useCartStore((state) =>
    state.items.reduce((total, item) => total + item.quantity, 0),
  );
  const subtotal = useCartStore((state) =>
    state.items.reduce((total, item) => total + item.unitPrice * item.quantity, 0),
  );

  return {
    totalItems,
    subtotal,
  };
}

export function getCartCheckoutPayload() {
  const items = useCartStore.getState().items;

  return items.map((item) => ({
    productId: item.productId,
    productVariantId: item.variantId ?? null,
    quantity: item.quantity,
  }));
}
