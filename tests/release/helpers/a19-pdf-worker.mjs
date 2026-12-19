import {parentPort,workerData} from "node:worker_threads";
import {selectBoardV1} from "../../../functions/api/_board_selection.js";
import {selectionPdf} from "../../../functions/api/_board_selection_pdf.js";

// The renderer runs synchronously. Pause this isolated test worker exactly
// when it starts laying out the second half of a real, saved board selection.
// Keep the original cells and all PDF library code intact.
const {board,presentation,signal,createdAt}=workerData;
const doc=selectBoardV1(board.document,presentation);
const index=Math.floor(doc.rows.length/2),row=doc.rows[index],cells=row.cells;
Object.defineProperty(row,"cells",{configurable:true,get(){
  Object.defineProperty(row,"cells",{value:cells});
  parentPort.postMessage({processed:index,total:doc.rows.length});
  if (Atomics.wait(signal,0,0,30000)==="timed-out") throw Error("Source update did not finish in time");
  return cells;
}});
const bytes=selectionPdf(doc,{name:board.name,version:board.version,sequence:1,lang:presentation.lang,period:presentation.period,createdAt});
parentPort.postMessage({bytes});
