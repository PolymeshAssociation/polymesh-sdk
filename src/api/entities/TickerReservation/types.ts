import { Identity } from '~/internal';

export enum TickerReservationStatus {
  /**
   * ticker hasn't been reserved or previous reservation expired
   */
  Free = 'Free',
  /**
   * ticker is currently reserved
   */
  Reserved = 'Reserved',
  /**
   * an Asset using this ticker has already been created
   */
  AssetCreated = 'AssetCreated',
}

export type TickerReservationDetails = {
  /**
   * Identity the ticker is registered to, null if it hasn't been reserved. For a ticker linked to an Asset, this is the only one
   *   that can unlink it. It is not the Asset's owner if an agent of the Asset linked a ticker of its own
   */
  owner: Identity | null;
  /**
   * date at which the reservation expires, null if it never expires (permanent reservation or Asset already launched)
   */
  expiryDate: Date | null;
} & (
  | {
      status: TickerReservationStatus.Free | TickerReservationStatus.Reserved;
    }
  | {
      status: TickerReservationStatus.AssetCreated;
      /**
       * Asset ID to which this ticker is linked.
       */
      assetId: string;
      /**
       * owner of the Asset to which this ticker is linked
       */
      assetOwner: Identity;
    }
);
