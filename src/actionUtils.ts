export function advance(p: number, cycleLength: number): number {
    const len = cycleLength >= 1 ? cycleLength : 1
    return (p % len) + 1
}

export function clampPosition(p: number, cycleLength: number): number {
    const len = cycleLength >= 1 ? cycleLength : 1
    if (p < 0) {
        return 0
    }
    if (p > len) {
        return len
    }
    return p
}

export function csvEscape(field: string): string {
    if (/[",\n\r]/.test(field)) {
        return `"${field.replace(/"/g, '""')}"`
    }
    return field
}

export function parseCsvRow(line: string): string[] {
    const fields: string[] = []
    let cur = ''
    let inQuotes = false
    for (let i = 0; i < line.length; i++) {
        const ch = line[i]
        if (inQuotes) {
            if (ch === '"') {
                if (line[i + 1] === '"') {
                    cur += '"'
                    i++
                } else {
                    inQuotes = false
                }
            } else {
                cur += ch
            }
        } else if (ch === '"') {
            inQuotes = true
        } else if (ch === ',') {
            fields.push(cur)
            cur = ''
        } else {
            cur += ch
        }
    }
    fields.push(cur)
    return fields
}
