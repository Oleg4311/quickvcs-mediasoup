/**
 *
 * @typeParam
 */
export interface WsEnvelope<T = any> {
  action: string;
  data?: T;
}