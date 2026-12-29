import BigNumber from 'bignumber.js';

import { addInstruction } from '~/api/procedures/addInstruction';
import {
  addInstructionTransformer,
  Context,
  createVenue,
  Instruction,
  modifyInstructionAffirmation,
  PolymeshError,
  Venue,
} from '~/internal';
import {
  historicalInstructionsQuery,
  withAllLegsAndAffirmations,
} from '~/middleware/queries/settlements';
import { Query } from '~/middleware/types';
import {
  AddInstructionWithVenueIdParams,
  CreateVenueParams,
  ErrorCode,
  HistoricalInstructionFilters,
  HistoricInstruction,
  InstructionAffirmationOperation,
  InstructionIdParams,
  ProcedureMethod,
  ResultSet,
} from '~/types';
import { Ensured } from '~/types/utils';
import { middlewareInstructionToHistoricInstruction } from '~/utils/conversion';
import { calculateNextKey, createProcedureMethod } from '~/utils/internal';

/**
 * Handles all Settlement related functionality
 */
export class Settlements {
  private readonly context: Context;

  /**
   * @hidden
   */
  constructor(context: Context) {
    this.context = context;

    this.createVenue = createProcedureMethod(
      { getProcedureAndArgs: args => [createVenue, args] },
      context
    );

    this.addInstruction = createProcedureMethod(
      {
        getProcedureAndArgs: args => {
          const { venueId, ...instruction } = args;
          return [addInstruction, { instructions: [instruction], venueId }];
        },
        transformer: addInstructionTransformer,
      },
      context
    );

    this.affirmInstruction = createProcedureMethod(
      {
        getProcedureAndArgs: args => [
          modifyInstructionAffirmation,
          { id: args.id, operation: InstructionAffirmationOperation.Affirm },
        ],
      },
      context
    );
  }

  /**
   * Retrieve a Venue by its ID
   *
   * @param args.id - identifier number of the Venue
   */
  public async getVenue(args: { id: BigNumber }): Promise<Venue> {
    const { context } = this;

    const venue = new Venue(args, context);

    const venueExists = await venue.exists();
    if (!venueExists) {
      throw new PolymeshError({
        code: ErrorCode.DataUnavailable,
        message: "The Venue doesn't exist",
      });
    }

    return venue;
  }

  /**
   * Retrieve an Instruction by its ID
   *
   * @param args.id - identifier number of the Instruction
   */
  public async getInstruction(args: { id: BigNumber }): Promise<Instruction> {
    const { context } = this;

    const instruction = new Instruction(args, context);

    const instructionExists = await instruction.exists();
    if (!instructionExists) {
      throw new PolymeshError({
        code: ErrorCode.DataUnavailable,
        message: "The Instruction doesn't exist",
      });
    }

    return instruction;
  }

  /**
   * Create a Venue under the ownership of the signing Identity
   */
  public createVenue: ProcedureMethod<CreateVenueParams, Venue>;

  /**
   * Create an Instruction to exchange Assets
   */
  public addInstruction: ProcedureMethod<
    AddInstructionWithVenueIdParams,
    Instruction[],
    Instruction
  >;

  /**
   * Affirm an Instruction (authorize)
   */
  public affirmInstruction: ProcedureMethod<InstructionIdParams, Instruction>;

  /**
   * Retrieve all Instructions that match the filter, newest first unless `filter.orderBy` says
   *   otherwise
   *
   * @param filter.orderBy - how to order the results: one key, or several to decide the rows a
   *   single key leaves tied. The read's own unique key is appended to whatever is passed, so
   *   that paging cannot repeat or skip a row
   * @param filter.size - page size
   * @param filter.start - page offset
   *
   * @note uses the middleware V2
   * @note supports pagination
   */
  public async getHistoricalInstructions(
    filter: HistoricalInstructionFilters
  ): Promise<ResultSet<HistoricInstruction>> {
    const { context } = this;

    const query = await historicalInstructionsQuery(filter, context, filter.orderBy);

    const {
      data: {
        instructions: { nodes, totalCount },
      },
    } = await context.queryMiddleware<Ensured<Query, 'instructions'>>(query);

    const instructionsResult = await withAllLegsAndAffirmations(nodes, context);

    const data = instructionsResult.map(middlewareInstruction =>
      middlewareInstructionToHistoricInstruction(middlewareInstruction, context)
    );

    const count = new BigNumber(totalCount);

    const next = calculateNextKey(count, data.length, filter.start);

    return {
      data,
      next,
      count,
    };
  }
}
