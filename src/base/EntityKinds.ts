/**
 * @hidden
 *
 * How long an address that isn't a MultiSig is remembered as such, in milliseconds. This is one block
 */
const PLAIN_ACCOUNT_LIFETIME = 6000;

/**
 * @hidden
 *
 * What a connection has learned about which kind of entity an address or an Asset ID stands for
 *
 * A MultiSig stays one, and so does the kind of an Asset once it is settled. An address that isn't a
 *   MultiSig can still become one, so that answer is only kept for a block
 */
export class EntityKinds {
  private readonly multiSigs = new Set<string>();

  private readonly plainAccounts = new Map<string, number>();

  private readonly accountReads = new Map<string, Promise<boolean>>();

  private readonly collections = new Map<string, boolean>();

  /**
   * Whether an address is that of a MultiSig, or `undefined` if that isn't known
   */
  public isMultiSig(address: string): boolean | undefined {
    if (this.multiSigs.has(address)) {
      return true;
    }

    const isPlain = (this.plainAccounts.get(address) ?? 0) > Date.now();

    return isPlain ? false : undefined;
  }

  /**
   * Remember that an address is that of a MultiSig, for as long as the connection lasts
   */
  public addMultiSig(address: string): void {
    this.multiSigs.add(address);
  }

  /**
   * Remember that an address isn't that of a MultiSig, for a block
   */
  public addPlainAccount(address: string): void {
    this.plainAccounts.set(address, Date.now() + PLAIN_ACCOUNT_LIFETIME);
  }

  /**
   * Drop the addresses that are no longer remembered. This goes through all of them, so it is done once
   *   per read and not once per address
   */
  private dropExpired(): void {
    const { plainAccounts } = this;
    const now = Date.now();

    plainAccounts.forEach((expiry, address) => {
      if (expiry <= now) {
        plainAccounts.delete(address);
      }
    });
  }

  /**
   * Find out which of the addresses are MultiSigs, reading only those that aren't known. An address
   *   that is already being read is not read again
   *
   * @param read - reads whether each of the addresses it is given is a MultiSig, in the same order
   */
  public areMultiSigs(
    addresses: string[],
    read: (unknown: string[]) => Promise<boolean[]>
  ): Promise<boolean[]> {
    const { accountReads } = this;

    const unknown = [...new Set(addresses)].filter(
      address => this.isMultiSig(address) === undefined && !accountReads.has(address)
    );

    if (unknown.length) {
      this.dropExpired();
      const reading = read(unknown);

      unknown.forEach((address, index) => {
        const answer = reading
          .then(results => {
            const isMultiSig = !!results[index];

            if (isMultiSig) {
              this.addMultiSig(address);
            } else {
              this.addPlainAccount(address);
            }

            return isMultiSig;
          })
          .finally(() => accountReads.delete(address));

        accountReads.set(address, answer);
      });
    }

    return Promise.all(
      addresses.map(
        address => accountReads.get(address) ?? Promise.resolve(!!this.isMultiSig(address))
      )
    );
  }

  /**
   * Whether an Asset is an NFT collection, or `undefined` if that isn't known
   */
  public isCollection(assetId: string): boolean | undefined {
    return this.collections.get(assetId);
  }

  /**
   * Remember whether an Asset is an NFT collection. This is kept for good, so it should only be
   *   called when it can't change
   */
  public setIsCollection(assetId: string, isCollection: boolean): void {
    this.collections.set(assetId, isCollection);
  }
}
