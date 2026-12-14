import crypto from 'crypto'

// Solo se debe importar desde codigo que corre en el servidor (rutas /api,
// server components): la clave nunca debe llegar al bundle del navegador.
const ALGORITHM = 'aes-256-gcm'
const IV_LENGTH = 12
const AUTH_TAG_LENGTH = 16

function getKey(): Buffer {
    const raw = process.env.SALARIO_ENCRYPTION_KEY
    if (!raw) throw new Error('Falta la variable de entorno SALARIO_ENCRYPTION_KEY')
    const key = Buffer.from(raw, 'base64')
    if (key.length !== 32) throw new Error('SALARIO_ENCRYPTION_KEY debe decodificar a 32 bytes (clave AES-256 en base64)')
    return key
}

export function encryptSalario(valor: number | null | undefined): string | null {
    if (valor === null || valor === undefined) return null
    const iv = crypto.randomBytes(IV_LENGTH)
    const cipher = crypto.createCipheriv(ALGORITHM, getKey(), iv)
    const ciphertext = Buffer.concat([cipher.update(String(valor), 'utf8'), cipher.final()])
    const authTag = cipher.getAuthTag()
    return Buffer.concat([iv, authTag, ciphertext]).toString('base64')
}

export function decryptSalario(valorEncriptado: string | null | undefined): number | null {
    if (!valorEncriptado) return null
    const data = Buffer.from(valorEncriptado, 'base64')
    const iv = data.subarray(0, IV_LENGTH)
    const authTag = data.subarray(IV_LENGTH, IV_LENGTH + AUTH_TAG_LENGTH)
    const ciphertext = data.subarray(IV_LENGTH + AUTH_TAG_LENGTH)
    const decipher = crypto.createDecipheriv(ALGORITHM, getKey(), iv)
    decipher.setAuthTag(authTag)
    const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()])
    return Number(plaintext.toString('utf8'))
}
