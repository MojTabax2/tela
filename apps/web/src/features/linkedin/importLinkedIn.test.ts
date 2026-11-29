import { describe, expect, it } from 'vitest'
import { parseConnectionsCsv } from './importLinkedIn.ts'

describe('parseConnectionsCsv', () => {
  it('skips the notes, reads quoted commas, keeps empty emails', () => {
    const csv = [
      'Notes:',
      '"When exporting your connection data, you may notice that some of the email addresses are missing."',
      '',
      'First Name,Last Name,URL,Email Address,Company,Position,Connected On',
      'Dana,Kim,https://www.linkedin.com/in/danakim,,"Northwind Labs, Inc.",Product Manager,12 Mar 2021',
      'Raj,Booth,https://www.linkedin.com/in/rajbooth,raj@example.com,Copperleaf Pay,Operations lead,01 Jan 2020',
    ].join('\n')
    const rows = parseConnectionsCsv(csv)
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({ firstName: 'Dana', lastName: 'Kim', email: '', company: 'Northwind Labs, Inc.', position: 'Product Manager' })
    expect(rows[1]!.email).toBe('raj@example.com')
  })
  it('returns nothing for other files', () => {
    expect(parseConnectionsCsv('a,b,c\n1,2,3')).toEqual([])
  })
})
