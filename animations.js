const arena = document.querySelector('.arena');
const treetotal = 90;
let trees = [];


function Forest() {
    for (let i = 0; i < treetotal; i++) {
        let tree = document.createElement('div');
        tree.className = 'tree';
        tree.innerText = '🌲';

        let angle = (i / treetotal) * 6.28;
        let distance = 35 + Math.random() * 10;
        tree.style.left = (48 + distance * Math.cos(angle)) + '%';
        tree.style.top = (48 + distance * Math.sin(angle)) + '%';



        arena.appendChild(tree);
        trees.push(tree);
    }
}


function burnForest() {
    for (let i = 0; i < trees.length; i++) {
        setTimeout(function() {
            trees[i].innerText = '🔥';
        },i * 500);
    }
}




function resetForest() {
    for (let i = 0; i < trees.length; i++) {
        trees[i].innerText = '🌲';
    }
}

Forest();


