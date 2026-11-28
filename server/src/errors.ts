// Ошибки, которые сервер показывает клиенту. code — стабильный идентификатор для фронтенда и переводов.
export class AppError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const badRequest = (code: string, message: string) => new AppError(400, code, message);
export const unauthorized = () => new AppError(401, 'unauthorized', 'Нужно войти');
export const forbidden = () => new AppError(403, 'forbidden', 'Нет прав на это действие');
export const notFound = (what: string) => new AppError(404, 'not_found', `${what}: не найдено`);
export const conflict = (code: string, message: string) => new AppError(409, code, message);
