import { Plus } from 'lucide-react';

import type { ButtonHTMLAttributes, ReactNode } from 'react';

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  image: ReactNode;
  name: string;
  stock: string;
  low: boolean;
  price: string;
  quantity: string | null;
}

export default function ProductCard({ image, name, stock, low, price, quantity, ...button }: Props) {
  return (
    <button className={'item' + (quantity ? ' chosen' : '')} {...button}>
      {image}
      <b>{name}</b>
      <small className={low ? 'text-amber-800' : ''}>{stock}</small>
      <div className="row spread w-full">
        {price}
        <span>{quantity || <Plus />}</span>
      </div>
    </button>
  );
}
