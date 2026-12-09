import { Link } from "react-router"
import {
  type ProductMapKey,
  getProductLabel,
  getProductType,
} from "@mito/domain/constants/productMap"
import { formatDateAsDMY } from "@mito/client/format"
import { Badge } from "@/components/ui/badge"
import { productTone } from "@/lib/tones"
import { type CustomerToPraticaColumn } from "./CustomerPraticaTable"

/** Two lines per practice, for a column narrower than 680 px (AC20) */
export function CustomerPracticeList(props: {
  pratica: CustomerToPraticaColumn[]
}) {
  return (
    <ul className="@[680px]:hidden divide-y divide-border rounded-md border border-border">
      {props.pratica.map((practice) => {
        const product = (practice.productId?.trim() ?? "") as ProductMapKey
        return (
          <li key={practice.id} className="flex flex-col gap-1 px-3 py-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <Link
                to={`/dashboard/pratiche/${practice.praticaId}`}
                aria-label={`Pratica ${practice.praticaId}`}
                className="font-medium text-primary underline-offset-4 hover:underline"
              >
                {practice.praticaId}
              </Link>
              <Badge
                tone={productTone(getProductType(product))}
                className="h-auto whitespace-normal"
              >
                {getProductLabel(product)}
              </Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              {[
                practice.state,
                `Liquidazione ${formatDateAsDMY(practice.dataLiquidazione)}`,
                practice.customerRole,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </li>
        )
      })}
    </ul>
  )
}
