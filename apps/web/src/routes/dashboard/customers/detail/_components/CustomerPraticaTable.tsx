import {
  useReactTable,
  type ColumnDef,
  getCoreRowModel,
  flexRender,
} from "@tanstack/react-table"
import {
  type ProductMapKey,
  getAllProductLabels,
  getProductLabel,
  getProductType,
} from "@mito/domain/constants/productMap"
import { Link } from "react-router"
import { Badge } from "@/components/ui/badge"
import { productTone } from "@/lib/tones"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { useRouter } from "@/lib/navigation"
import { type CustomerPractice } from "@mito/contract/customer"
import { formatDateAsDMY } from "@mito/client/format"

export type CustomerToPraticaColumn = typeof CustomerPractice.Type

const praticheTableColumns: ColumnDef<CustomerToPraticaColumn>[] = [
  {
    header: () => <div className="flex items-center">ID</div>,
    cell: (props) => (
      <div className="text-left">
        <Link
          to={`/dashboard/pratiche/${props.row.original.praticaId}`}
          aria-label={`Pratica ${props.row.original.praticaId}`}
          className="font-medium text-primary underline-offset-4 hover:underline"
          // The row opens the same page: don't navigate twice
          onClick={(event) => event.stopPropagation()}
        >
          {props.row.original.praticaId}
        </Link>
      </div>
    ),
    accessorKey: "praticaId",
  },
  {
    header: "Prodotto",
    accessorKey: "productId",
    meta: {
      filterValues: getAllProductLabels(),
    },
    cell: ({ row }) => {
      const product = row.original.productId?.trim()
      return (
        <div className="text-xs capitalize">
          <Badge
            tone={productTone(
              getProductType(product!.toString() as ProductMapKey)
            )}
          >
            {getProductLabel(product?.toString() as ProductMapKey)}
          </Badge>
        </div>
      )
    },
  },
  {
    header: "Ruolo",
    accessorKey: "customerRole",
    cell: (props) => (
      <div className="text-left">{props.row.original.customerRole}</div>
    ),
  },
  {
    header: "Stato",
    accessorKey: "state",
  },
  {
    header: () => <div className="text-center">Data Liquidazione</div>,
    accessorKey: "dataLiquidazione",
    cell: (props) => (
      <div className="text-center">
        {formatDateAsDMY(props.row.original.dataLiquidazione)}
      </div>
    ),
  },
]

export const CustomerPraticaTable = (props: {
  pratica: CustomerToPraticaColumn[]
}) => {
  const { pratica } = props

  const table = useReactTable({
    data: pratica,
    columns: praticheTableColumns,
    getCoreRowModel: getCoreRowModel(),
  })
  const router = useRouter()
  return (
    // A zone that scrolls is reachable with the Tab (AC35); it is the one
    // that scrolls, not the table's own container
    <div
      role="region"
      aria-label="Pratiche Cliente"
      tabIndex={0}
      className="overflow-x-auto [&_[data-slot=table-container]]:overflow-visible"
    >
      <Table className="overflow-hidden">
        <TableHeader>
          {table.getHeaderGroups().map((headerGroup) => (
            <TableRow key={headerGroup.id}>
              {headerGroup.headers.map((header) => {
                return (
                  <TableHead key={header.id}>
                    {header.isPlaceholder
                      ? null
                      : flexRender(
                          header.column.columnDef.header,
                          header.getContext()
                        )}
                  </TableHead>
                )
              })}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {table.getRowModel().rows?.length ? (
            table.getRowModel().rows.map((row) => (
              <TableRow
                className="cursor-pointer"
                key={row.id}
                data-state={row.getIsSelected() && "selected"}
                onClick={() =>
                  router.push(
                    `/dashboard/pratiche/${row.getAllCells()[0]?.getValue() as string}`
                  )
                }
              >
                {row.getVisibleCells().map((cell) => (
                  <TableCell key={cell.id}>
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </TableCell>
                ))}
              </TableRow>
            ))
          ) : (
            <TableRow>
              <TableCell
                colSpan={praticheTableColumns.length}
                className="h-24 text-center"
              >
                No results.
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  )
}
