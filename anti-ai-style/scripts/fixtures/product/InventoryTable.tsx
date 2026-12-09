// Fixture: a dense inventory table built from product decisions.
import { formatPrice } from "./format";

const rows = [
  { sku: "CUP-0102", name: "手沖濾杯（陶瓷）", price: 680, onSale: false, stock: 24 },
  { sku: "MAT-0215", name: "亞麻餐墊（2 入）", price: 420, onSale: true, stock: 3 },
  { sku: "MUG-0878", name: "北歐風手工陶瓷馬克杯禮盒", price: 590, onSale: false, stock: 0 },
  { sku: "BTL-0500", name: "不鏽鋼保溫瓶 500ml", price: 890, onSale: true, stock: 57 },
];

export function InventoryTable() {
  return (
    <table className="w-full border-collapse text-sm tabular-nums">
      <thead>
        <tr className="border-b border-divider text-secondary">
          <th className="py-2 text-left font-normal">商品</th>
          <th className="py-2 text-right font-normal">售價</th>
          <th className="py-2 text-right font-normal">庫存</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.sku} className="h-11 border-b border-divider transition-colors hover:bg-surface-raised">
            <td className="text-left">
              {row.name} <span className="text-secondary">{row.sku}</span>
            </td>
            <td className={row.onSale ? "text-right text-sale" : "text-right"}>{formatPrice(row.price)}</td>
            <td className={row.stock > 0 ? "text-right text-in-stock" : "text-right text-secondary"}>
              {row.stock}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
