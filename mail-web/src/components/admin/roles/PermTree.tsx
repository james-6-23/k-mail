import React from 'react'
import { ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Checkbox } from '../kit'

export interface PermNode {
  permId: number
  name: string
  permKey: string | null
  pid: number
  type: number
  sort: number
  children?: PermNode[]
}

const hasChildren = (node: PermNode) => Boolean(node.children && node.children.length > 0)

/** 收集节点下所有叶子 id（无子节点的节点自身即为叶子） */
function leafIds(node: PermNode): number[] {
  if (!hasChildren(node)) return [node.permId]
  return node.children!.flatMap(leafIds)
}

function findNode(nodes: PermNode[], permId: number): PermNode | undefined {
  for (const node of nodes) {
    if (node.permId === permId) return node
    if (node.children) {
      const hit = findNode(node.children, permId)
      if (hit) return hit
    }
  }
  return undefined
}

export function findPermByKey(nodes: PermNode[], permKey: string): PermNode | undefined {
  for (const node of nodes) {
    if (node.permKey === permKey) return node
    if (node.children) {
      const hit = findPermByKey(node.children, permKey)
      if (hit) return hit
    }
  }
  return undefined
}

/**
 * 等价于 el-tree 的 setCheckedKeys(ids)：
 * 选中叶子即选中自身，选中父节点则级联选中全部子孙。只记录叶子状态，父节点状态由叶子推导。
 */
export function idsToCheckedLeaves(tree: PermNode[], ids: number[]): Set<number> {
  const checked = new Set<number>()
  for (const id of ids) {
    const node = findNode(tree, id)
    if (!node) {
      // 树还没加载出来时先原样保留，提交时会按树结构重新计算
      checked.add(id)
      continue
    }
    leafIds(node).forEach((leaf) => checked.add(leaf))
  }
  return checked
}

/**
 * 等价于 el-tree 的 [...getCheckedKeys(), ...getHalfCheckedKeys()]：
 * 已选叶子 + 全选或半选（至少一个子孙被选中）的父节点。
 */
export function collectPermIds(tree: PermNode[], checked: Set<number>): number[] {
  const result: number[] = []
  const walk = (node: PermNode): boolean => {
    if (!hasChildren(node)) {
      const on = checked.has(node.permId)
      if (on) result.push(node.permId)
      return on
    }
    let any = false
    for (const child of node.children!) {
      if (walk(child)) any = true
    }
    if (any) result.push(node.permId)
    return any
  }
  tree.forEach(walk)
  return result
}

export function PermTree({
  tree,
  checked,
  onCheckedChange,
  expanded,
  onExpandedChange,
  renderExtra,
}: {
  tree: PermNode[]
  checked: Set<number>
  onCheckedChange: (next: Set<number>) => void
  expanded: Set<number>
  onExpandedChange: (next: Set<number>) => void
  /** 节点名称右侧的附加控件（如发件次数、邮箱数量） */
  renderExtra?: (node: PermNode) => React.ReactNode
}) {
  const toggleNode = (node: PermNode, on: boolean) => {
    const next = new Set(checked)
    leafIds(node).forEach((id) => (on ? next.add(id) : next.delete(id)))
    onCheckedChange(next)
  }

  const toggleExpand = (id: number) => {
    const next = new Set(expanded)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    onExpandedChange(next)
  }

  const renderNode = (node: PermNode, depth: number): React.ReactNode => {
    const parent = hasChildren(node)
    const leaves = leafIds(node)
    const count = leaves.filter((id) => checked.has(id)).length
    const all = count === leaves.length && leaves.length > 0
    const half = count > 0 && !all
    const open = expanded.has(node.permId)
    const extra = renderExtra?.(node)

    return (
      <div key={node.permId}>
        <div
          className={cn(
            'flex min-h-10 flex-wrap items-center gap-x-2 gap-y-1.5 rounded-xl py-1.5 pr-2 transition-colors hover:bg-surface-2',
            depth === 0 ? 'pl-1' : 'pl-9'
          )}
        >
          {depth === 0 &&
            (parent ? (
              <button
                type="button"
                onClick={() => toggleExpand(node.permId)}
                aria-expanded={open}
                className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg"
              >
                <ChevronRight className={cn('h-4 w-4 transition-transform duration-150', open && 'rotate-90')} />
              </button>
            ) : (
              <span className="h-6 w-6 shrink-0" />
            ))}
          <Checkbox
            checked={all}
            indeterminate={half}
            onChange={(on) => toggleNode(node, on)}
            label={<span className={cn(depth === 0 ? 'font-medium text-fg' : 'text-fg-2')}>{node.name}</span>}
          />
          {parent && (
            <span className="text-xs tabular-nums text-fg-3">
              {count}/{leaves.length}
            </span>
          )}
          {extra && <div className="ml-auto flex flex-wrap items-center gap-1.5">{extra}</div>}
        </div>
        {parent && open && <div className="pb-1">{node.children!.map((child) => renderNode(child, depth + 1))}</div>}
      </div>
    )
  }

  return <div className="space-y-0.5">{tree.map((node) => renderNode(node, 0))}</div>
}
